import { and, eq, ne } from 'drizzle-orm'
import type { Db } from '../../db/client'
import {
  contracts,
  dispatches,
  engineers,
  sites,
  ticketEvents,
  tickets,
  type ContractTier,
  type DispatchStatus,
  type Engineer,
  type Site,
  type Ticket
} from '../../db/schema'
import { conflict, notFound, unprocessable } from '../../lib/errors'
import { calcSla } from '../../legacy/sla'
import type { CreateDispatchInput, UpdateDispatchInput } from './dispatch-schema'
import { calcEtaMinutes, evaluateFit, haversineKm, rankSuggestions } from './eta'

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

const firstName = (name: string) => name.split(' ')[0] || name

const STATUS_LABEL: Record<DispatchStatus, string> = {
  assigned: 'ส่งแล้ว',
  en_route: 'กำลังเดินทาง',
  onsite: 'ถึงหน้างาน',
  done: 'เสร็จสิ้น'
}

// ลำดับที่อนุญาตเท่านั้น: assigned → en_route → onsite → done
const NEXT_STATUS: Record<DispatchStatus, DispatchStatus | null> = {
  assigned: 'en_route',
  en_route: 'onsite',
  onsite: 'done',
  done: null
}

const EVENT_BODY: Record<Exclude<DispatchStatus, 'assigned'>, (name: string) => string> = {
  en_route: (name) => `${name}กำลังเดินทางไปหน้างาน`,
  onsite: (name) => `${name}ถึงหน้างานแล้ว`,
  done: (name) => `${name}ทำงานที่หน้างานเสร็จแล้ว`
}

const findTicket = async (db: Executor, code: string) => {
  const [row] = await db
    .select({ ticket: tickets, tier: contracts.tier })
    .from(tickets)
    .innerJoin(contracts, eq(tickets.contractId, contracts.id))
    .where(eq(tickets.code, code))
  if (!row) throw notFound(`ไม่พบ Ticket ${code} ตรวจเลข Ticket อีกครั้ง`)
  return row
}

const assertOnsiteTicket = (ticket: Ticket) => {
  if (!ticket.requiresOnsite) {
    throw unprocessable(
      'ONSITE_NOT_REQUIRED',
      `ส่งช่างไม่ได้ Ticket ${ticket.code} ไม่ต้องไปหน้างาน แก้ไขจากระยะไกลหรือเปลี่ยนเป็นงานที่ต้องไปหน้างานก่อน`
    )
  }
}

const findTicketSite = async (db: Executor, ticket: Ticket) => {
  if (!ticket.siteId) {
    throw unprocessable(
      'SITE_REQUIRED',
      `Ticket ${ticket.code} ยังไม่ได้ระบุหน้างาน ระบุหน้างานก่อนจึงคำนวณเวลาเดินทางของช่างได้`
    )
  }
  const [site] = await db.select().from(sites).where(eq(sites.id, ticket.siteId))
  if (!site) throw notFound(`ไม่พบหน้างานของ Ticket ${ticket.code} ตรวจข้อมูลหน้างานอีกครั้ง`)
  return site
}

/**
 * เวลาที่เหลือของขั้น "ถึงหน้างาน" ใช้ calcSla เดิมไปก่อน (Legacy นับนาฬิกาธรรมดา)
 * calcSla คืนเวลาของขั้นถัดไปเท่านั้น จึงส่งสำเนา Ticket ที่ตอบรับแล้วและยังไม่ถึงหน้างาน
 * P4 ไม่มีขั้นถึงหน้างาน คืน null
 */
const onsiteRemainingMinutes = (ticket: Ticket, tier: ContractTier, now: Date): number | null => {
  if (ticket.priority === 4) return null
  const sla = calcSla(
    {
      ...ticket,
      status: 'acknowledged',
      acknowledgedAt: ticket.acknowledgedAt ?? ticket.reportedAt,
      onsiteAt: null
    },
    tier,
    now
  )
  return sla.remainingMinutes
}

/** จุดเริ่มและ ETA ของช่าง ช่างที่เดินทางหรืออยู่หน้างานของลูกค้ารายเดียวกันใช้ตำแหน่งหน้างานนั้น */
const estimate = (ticket: Ticket, site: Site, engineer: Engineer, currentSite: Site | null) => {
  const sameCustomer =
    currentSite !== null &&
    (engineer.status === 'en_route' || engineer.status === 'onsite') &&
    currentSite.customerId === ticket.customerId
  const origin = sameCustomer ? currentSite : engineer
  const distanceKm = haversineKm(origin, site)
  const etaMinutes = calcEtaMinutes({ distanceKm, engineerStatus: engineer.status })
  return {
    etaMinutes,
    distanceKm,
    origin: sameCustomer ? ('site' as const) : ('engineer' as const),
    sameCustomer
  }
}

/** AC-1 ถึง AC-4: รายชื่อช่างที่ไม่ใช่ off เรียงตาม ETA พร้อมบอกว่าทัน SLA หรือไม่ */
export const suggestEngineers = async (db: Db, code: string, now: Date) => {
  const { ticket, tier } = await findTicket(db, code)
  assertOnsiteTicket(ticket)
  const site = await findTicketSite(db, ticket)
  const remaining = onsiteRemainingMinutes(ticket, tier, now)

  const rows = await db
    .select({ engineer: engineers, currentSite: sites })
    .from(engineers)
    .leftJoin(sites, eq(engineers.currentSiteId, sites.id))
    .where(ne(engineers.status, 'off'))

  const items = rows.map(({ engineer, currentSite }) => {
    const eta = estimate(ticket, site, engineer, currentSite)
    const fit =
      remaining === null
        ? { fitsSla: true, lateByMinutes: 0 }
        : evaluateFit(eta.etaMinutes, remaining)
    return {
      engineerId: engineer.id,
      name: engineer.name,
      initials: engineer.initials,
      team: engineer.team,
      status: engineer.status,
      etaMinutes: eta.etaMinutes,
      distanceKm: Math.round(eta.distanceKm * 100) / 100,
      origin: eta.origin,
      sameCustomer: eta.sameCustomer,
      ...fit
    }
  })

  return {
    ticket: { code: ticket.code, onsiteRemainingMinutes: remaining },
    items: rankSuggestions(items)
  }
}

const isUniqueViolation = (err: unknown) => {
  const cause = err instanceof Error && err.cause instanceof Error ? err.cause : err
  return cause instanceof Error && cause.message.includes('UNIQUE constraint failed')
}

const alreadyActive = (code: string) =>
  conflict(
    'DISPATCH_ALREADY_ACTIVE',
    `ส่งช่างไม่ได้ Ticket ${code} มีช่างที่ยังทำงานอยู่ ปิดงานของช่างคนเดิมก่อนส่งคนใหม่`
  )

/** AC-5: ส่งช่างไปหน้างาน (ต้องเป็น Ticket ที่ต้องไปหน้างาน และมีการส่งที่ยังไม่จบได้ครั้งละ 1 รายการ) */
export const createDispatch = async (
  db: Db,
  code: string,
  input: CreateDispatchInput,
  now: Date
) => {
  const { ticket } = await findTicket(db, code)
  const [row] = await db
    .select({ engineer: engineers, currentSite: sites })
    .from(engineers)
    .leftJoin(sites, eq(engineers.currentSiteId, sites.id))
    .where(eq(engineers.id, input.engineerId))
  if (!row) throw notFound(`ไม่พบช่างรหัส ${input.engineerId} ตรวจรหัสช่างอีกครั้ง`)
  const { engineer, currentSite } = row

  assertOnsiteTicket(ticket)
  if (engineer.status === 'off') {
    throw unprocessable(
      'ENGINEER_OFF',
      `ส่ง${firstName(engineer.name)}ไม่ได้ ช่างไม่ได้เข้างาน เลือกช่างคนอื่น`
    )
  }
  const site = await findTicketSite(db, ticket)
  const { etaMinutes } = estimate(ticket, site, engineer, currentSite)
  const at = now.toISOString()

  try {
    return await db.transaction(async (tx) => {
      const [active] = await tx
        .select({ id: dispatches.id })
        .from(dispatches)
        .where(and(eq(dispatches.ticketId, ticket.id), ne(dispatches.status, 'done')))
      if (active) throw alreadyActive(ticket.code)

      const [created] = await tx
        .insert(dispatches)
        .values({
          ticketId: ticket.id,
          engineerId: engineer.id,
          status: 'assigned',
          etaMinutes,
          createdAt: at,
          updatedAt: at
        })
        .returning()
      if (!created) throw new Error('บันทึกการส่งช่างไม่สำเร็จ')

      await tx.update(tickets).set({ engineerId: engineer.id }).where(eq(tickets.id, ticket.id))
      await tx.insert(ticketEvents).values({
        ticketId: ticket.id,
        kind: 'system',
        author: 'ระบบ',
        body: `ส่ง${firstName(engineer.name)}ไปหน้างาน`,
        createdAt: at
      })

      return {
        id: created.id,
        ticketCode: ticket.code,
        engineerId: engineer.id,
        status: created.status,
        etaMinutes: created.etaMinutes,
        createdAt: created.createdAt
      }
    })
  } catch (err) {
    // กันกรณีส่ง 2 คำขอพร้อมกัน Index ใน Migration จะปฏิเสธรายการที่สอง
    if (isUniqueViolation(err)) throw alreadyActive(ticket.code)
    throw err
  }
}

/** AC-6: เปลี่ยนสถานะตามลำดับ assigned → en_route → onsite → done เท่านั้น */
export const updateDispatchStatus = async (
  db: Db,
  id: number,
  input: UpdateDispatchInput,
  now: Date
) => {
  const [row] = await db
    .select({ dispatch: dispatches, ticket: tickets, engineer: engineers })
    .from(dispatches)
    .innerJoin(tickets, eq(dispatches.ticketId, tickets.id))
    .innerJoin(engineers, eq(dispatches.engineerId, engineers.id))
    .where(eq(dispatches.id, id))
  if (!row) throw notFound(`ไม่พบการส่งช่างหมายเลข ${id} ตรวจหมายเลขอีกครั้ง`)
  const { dispatch, ticket, engineer } = row

  if (NEXT_STATUS[dispatch.status] !== input.status) {
    const next = NEXT_STATUS[dispatch.status]
    const hint = next
      ? `ต้องเปลี่ยนเป็น "${STATUS_LABEL[next]}" ก่อน`
      : 'การส่งช่างนี้จบแล้ว หากต้องการส่งช่างอีกครั้งให้ส่งช่างใหม่'
    throw conflict(
      'INVALID_TRANSITION',
      `เปลี่ยนสถานะไม่ได้ จาก "${STATUS_LABEL[dispatch.status]}" ไป "${STATUS_LABEL[input.status]}" ${hint}`
    )
  }

  const at = now.toISOString()
  return db.transaction(async (tx) => {
    await tx
      .update(dispatches)
      .set({ status: input.status, updatedAt: at })
      .where(eq(dispatches.id, dispatch.id))
    if (input.status === 'onsite') {
      await tx.update(tickets).set({ onsiteAt: at }).where(eq(tickets.id, ticket.id))
    }
    await tx.insert(ticketEvents).values({
      ticketId: ticket.id,
      kind: 'system',
      author: 'ระบบ',
      body: EVENT_BODY[input.status](firstName(engineer.name)),
      createdAt: at
    })
    return {
      id: dispatch.id,
      ticketCode: ticket.code,
      engineerId: dispatch.engineerId,
      status: input.status,
      etaMinutes: dispatch.etaMinutes,
      updatedAt: at
    }
  })
}
