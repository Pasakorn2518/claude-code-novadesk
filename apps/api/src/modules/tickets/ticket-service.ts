import { and, asc, eq, ne, or, sql, type SQLWrapper } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { contracts, customers, engineers, sites, ticketEvents, tickets } from '../../db/schema'
import { notFound, unprocessable } from '../../lib/errors'
import { isContractActive, thaiDateOf } from '../contracts/contract-service'
import { formatThaiDate, toTicketRow } from '../../legacy/ticket-utils'
import { calcSla } from '../sla/sla-engine'
import { loadHolidays } from '../sla/sla-holidays'
import { nextTicketCode } from './ticket-code'
import { sortTickets } from './ticket-sort'
import type { CreateTicketInput, ListTicketsQuery } from './ticket-schema'

const ticketRows = (db: Db) =>
  db
    .select({ ticket: tickets, customer: customers, contract: contracts, engineer: engineers })
    .from(tickets)
    .innerJoin(customers, eq(tickets.customerId, customers.id))
    .innerJoin(contracts, eq(tickets.contractId, contracts.id))
    .leftJoin(engineers, eq(tickets.engineerId, engineers.id))

/** คำค้นอยู่ในข้อความไหนก็ได้ ไม่สนตัวพิมพ์ ใช้ instr เพื่อให้ % และ _ เป็นตัวอักษรธรรมดา */
const contains = (column: SQLWrapper, q: string) => sql`instr(lower(${column}), lower(${q})) > 0`

/**
 * รายการ Ticket ค้นหาและกรองได้ (ยังใช้ legacy/ticket-utils ประกอบแถว)
 * - ไม่ส่ง status = เฉพาะที่ยังไม่ปิด ส่ง status=resolved เพื่อดูที่ปิดแล้ว
 * - q ค้นจากเลข Ticket เรื่อง ชื่อลูกค้า และเลขสัญญา
 */
export const listTickets = async (
  db: Db,
  now: Date,
  query: ListTicketsQuery = { q: undefined }
) => {
  const holidays = await loadHolidays(db)
  const rows = await ticketRows(db).where(
    and(
      query.status ? eq(tickets.status, query.status) : ne(tickets.status, 'resolved'),
      query.tier ? eq(contracts.tier, query.tier) : undefined,
      query.customerId ? eq(tickets.customerId, query.customerId) : undefined,
      query.q
        ? or(
            contains(tickets.code, query.q),
            contains(tickets.title, query.q),
            contains(customers.name, query.q),
            contains(contracts.number, query.q)
          )
        : undefined
    )
  )
  return sortTickets(rows.map((row) => toTicketRow(row, now, holidays)))
}

const REJECT_HINT = 'เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า'

/**
 * ตรวจก่อนออกเลข: ลูกค้า สัญญา และหน้างานต้องมีอยู่จริง เป็นของลูกค้ารายเดียวกัน
 * และสัญญาต้องยังใช้งานอยู่ ณ วันที่รับแจ้ง (ตามเวลาไทย) ไม่ผ่านตอบ 422
 */
const assertContractUsable = async (db: Db, input: CreateTicketInput, now: Date) => {
  const [customer] = await db.select().from(customers).where(eq(customers.id, input.customerId))
  if (!customer) {
    throw unprocessable(
      'CUSTOMER_NOT_FOUND',
      `ไม่พบลูกค้ารหัส ${input.customerId} เลือกลูกค้าจากรายการอีกครั้ง`
    )
  }

  const [contract] = await db.select().from(contracts).where(eq(contracts.id, input.contractId))
  if (!contract) {
    throw unprocessable('CONTRACT_NOT_FOUND', `ไม่พบสัญญารหัส ${input.contractId} ตรวจรหัสสัญญาอีกครั้ง`)
  }
  if (contract.customerId !== customer.id) {
    throw unprocessable(
      'CONTRACT_CUSTOMER_MISMATCH',
      `บันทึกไม่ได้ สัญญา ${contract.number} ไม่ใช่สัญญาของ ${customer.name} ${REJECT_HINT}`
    )
  }

  const today = thaiDateOf(now)
  if (today < contract.startDate) {
    throw unprocessable(
      'CONTRACT_NOT_STARTED',
      `บันทึกไม่ได้ สัญญา ${contract.number} จะเริ่มใช้งานวันที่ ${formatThaiDate(contract.startDate)} ${REJECT_HINT}`
    )
  }
  if (!isContractActive(contract, today)) {
    throw unprocessable(
      'CONTRACT_EXPIRED',
      `บันทึกไม่ได้ สัญญา ${contract.number} สิ้นสุดแล้วเมื่อ ${formatThaiDate(contract.endDate)} ${REJECT_HINT}`
    )
  }

  if (input.siteId) {
    const [site] = await db.select().from(sites).where(eq(sites.id, input.siteId))
    if (!site) {
      throw unprocessable(
        'SITE_NOT_FOUND',
        `ไม่พบหน้างานรหัส ${input.siteId} เลือกหน้างานจากรายการอีกครั้ง`
      )
    }
    if (site.customerId !== customer.id) {
      throw unprocessable(
        'SITE_CUSTOMER_MISMATCH',
        `บันทึกไม่ได้ หน้างาน ${site.name} ไม่ใช่ของ ${customer.name} เลือกหน้างานของลูกค้ารายนี้`
      )
    }
  }

  return contract
}

const MAX_CODE_ATTEMPTS = 3

/** Error จากการชน unique ของ tickets.code (Drizzle ห่อ Error ของ SQLite ไว้ใน cause) */
const isCodeConflict = (err: unknown): boolean => {
  const messages = [err, err instanceof Error ? err.cause : undefined].map((e) =>
    e instanceof Error ? e.message : ''
  )
  return messages.some((m) => m.includes('UNIQUE constraint failed: tickets.code'))
}

/**
 * สร้าง Ticket ใหม่พร้อมบันทึกเหตุการณ์ "รับแจ้งเหตุ"
 *
 * ขั้นตอน
 * 1. ตรวจลูกค้า สัญญา และหน้างาน (ไม่ผ่านตอบ 422 ก่อนออกเลข)
 * 2. ออกเลข Ticket ถัดไปด้วย nextTicketCode ถ้าชนกับคำขออื่นที่ออกเลขพร้อมกันให้ออกใหม่ ไม่เกิน 3 ครั้ง
 * 3. บันทึก Ticket สถานะ new พร้อมเวลารับแจ้ง
 * 4. บันทึกเหตุการณ์ของระบบใน ticket_events
 */
export const createTicket = async (db: Db, input: CreateTicketInput, now: Date) => {
  const reportedAt = now.toISOString()

  const contract = await assertContractUsable(db, input, now)

  let ticket: typeof tickets.$inferSelect | undefined
  for (let attempt = 1; !ticket; attempt++) {
    const code = await nextTicketCode(db)
    try {
      ;[ticket] = await db
        .insert(tickets)
        .values({
          code,
          customerId: input.customerId,
          contractId: input.contractId,
          siteId: input.siteId ?? null,
          title: input.title,
          description: input.description ?? '',
          priority: input.priority,
          channel: input.channel,
          requiresOnsite: input.requiresOnsite,
          status: 'new',
          reportedAt
        })
        .returning()
    } catch (err) {
      if (!isCodeConflict(err) || attempt >= MAX_CODE_ATTEMPTS) throw err
    }
  }

  await db.insert(ticketEvents).values({
    ticketId: ticket.id,
    kind: 'system',
    author: 'ระบบ',
    body: `รับแจ้งเหตุ ${ticket.code}`,
    createdAt: reportedAt
  })

  return { ...ticket, contract }
}

/** รายละเอียด Ticket พร้อมลูกค้า สัญญา หน้างาน ช่าง SLA และประวัติ */
export const getTicketByCode = async (db: Db, code: string, now: Date) => {
  const [row] = await ticketRows(db).where(eq(tickets.code, code))
  if (!row) throw notFound(`ไม่พบ Ticket ${code} ตรวจเลข Ticket อีกครั้ง`)

  const [site] = row.ticket.siteId
    ? await db.select().from(sites).where(eq(sites.id, row.ticket.siteId))
    : []
  const events = await db
    .select()
    .from(ticketEvents)
    .where(eq(ticketEvents.ticketId, row.ticket.id))
    .orderBy(asc(ticketEvents.createdAt), asc(ticketEvents.id))

  return {
    ...row.ticket,
    customer: row.customer,
    contract: row.contract,
    site: site ?? null,
    engineer: row.engineer,
    sla: calcSla({ ...row.ticket, tier: row.contract.tier }, await loadHolidays(db), now),
    events
  }
}
