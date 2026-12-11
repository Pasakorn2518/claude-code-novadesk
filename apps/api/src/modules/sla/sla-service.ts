import { asc, eq } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { alertRules, contracts, customers, tickets } from '../../db/schema'
import { notFound } from '../../lib/errors'
import { listTickets } from '../tickets/ticket-service'
import { breachedStages, calcSla, formatDuration, type SlaTicket } from './sla-engine'
import { loadHolidays } from './sla-holidays'
import { stageTarget } from './sla-targets'

/** เป้าหมายอัตราทำได้ตาม SLA (ร้อยละ) ตาม Mockup */
export const SLA_TARGET_PERCENT = 95
const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

const slaRows = (db: Db) =>
  db
    .select({ ticket: tickets, tier: contracts.tier, customer: customers })
    .from(tickets)
    .innerJoin(contracts, eq(tickets.contractId, contracts.id))
    .innerJoin(customers, eq(tickets.customerId, customers.id))

const toSlaTicket = (ticket: typeof tickets.$inferSelect, tier: SlaTicket['tier']): SlaTicket => ({
  tier,
  priority: ticket.priority,
  requiresOnsite: ticket.requiresOnsite,
  status: ticket.status,
  pausedReason: ticket.pausedReason,
  reportedAt: ticket.reportedAt,
  acknowledgedAt: ticket.acknowledgedAt,
  onsiteAt: ticket.onsiteAt,
  resolvedAt: ticket.resolvedAt
})

/** Ticket ที่ปิดภายใน N วันล่าสุด หรือยังไม่ปิด (ใช้นับอัตราทำได้และเกินแยกลูกค้า) */
const inWindow = (ticket: typeof tickets.$inferSelect, since: number) =>
  ticket.status !== 'resolved' ||
  (ticket.resolvedAt !== null && Date.parse(ticket.resolvedAt) >= since)

/** สรุป 4 ช่องบนหน้า SLA วันนี้ */
export const getSlaSummary = async (db: Db, now: Date) => {
  const [rows, holidays] = await Promise.all([slaRows(db), loadHolidays(db)])
  const open = rows.filter((row) => row.ticket.status !== 'resolved')

  const soon = new Date(now.getTime() + 60 * MINUTE_MS)
  let breachNow = 0
  let longestOverdue: { code: string; text: string } | null = null
  let longestOverdueMinutes = 0
  let breachWithinHour = 0
  let breachWithinHourNoEngineer = 0
  let paused = 0

  for (const { ticket, tier } of open) {
    const slaTicket = toSlaTicket(ticket, tier)
    const sla = calcSla(slaTicket, holidays, now)
    if (sla.state === 'paused') {
      paused += 1
    } else if (sla.state === 'breach') {
      breachNow += 1
      // เทียบความเกินเป็นนาทีนาฬิกาปกติไม่ได้ทุกกรณี จึงเทียบหน่วยของ SLA ขั้นนั้นตรง ๆ แล้วแสดงตามหน่วยนั้น
      const overdue = -sla.remainingMinutes
      if (sla.stage && overdue >= longestOverdueMinutes) {
        longestOverdueMinutes = overdue
        const { business } = stageTarget(tier, ticket.priority, sla.stage)
        longestOverdue = { code: ticket.code, text: formatDuration(overdue, business) }
      }
    } else if (calcSla(slaTicket, holidays, soon).state === 'breach') {
      breachWithinHour += 1
      if (!ticket.engineerId) breachWithinHourNoEngineer += 1
    }
  }

  const since = now.getTime() - 30 * DAY_MS
  const closed = rows.filter(
    (row) => row.ticket.resolvedAt !== null && Date.parse(row.ticket.resolvedAt) >= since
  )
  const met = closed.filter(
    (row) => breachedStages(toSlaTicket(row.ticket, row.tier), holidays, now).length === 0
  ).length

  return {
    compliance: {
      percent: closed.length ? Math.round((met / closed.length) * 100) : null,
      targetPercent: SLA_TARGET_PERCENT,
      resolved: closed.length,
      met
    },
    breachNow: { count: breachNow, longestOverdue },
    breachWithinHour: { count: breachWithinHour, withoutEngineer: breachWithinHourNoEngineer },
    paused: { count: paused }
  }
}

/** "ต้องจัดการก่อน": Ticket ที่เกินและใกล้เกิน เรียงเหมือนคิวงาน */
export const listAttention = async (db: Db, now: Date) => {
  const items = await listTickets(db, now)
  return items.filter((item) => item.sla.state === 'breach' || item.sla.state === 'risk')
}

/** จำนวน Ticket ที่เกิน SLA อย่างน้อย 1 ขั้นใน N วัน แยกตามลูกค้า มากไปน้อย */
export const getBreachesByCustomer = async (db: Db, now: Date, days: number) => {
  const [rows, holidays] = await Promise.all([slaRows(db), loadHolidays(db)])
  const since = now.getTime() - days * DAY_MS
  const counts = new Map<string, { customerId: string; name: string; count: number }>()
  for (const { ticket, tier, customer } of rows) {
    if (!inWindow(ticket, since)) continue
    if (breachedStages(toSlaTicket(ticket, tier), holidays, now).length === 0) continue
    const entry = counts.get(customer.id) ?? {
      customerId: customer.id,
      name: customer.name,
      count: 0
    }
    entry.count += 1
    counts.set(customer.id, entry)
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'th')
  )
}

export const listAlertRules = (db: Db) =>
  db.select().from(alertRules).orderBy(asc(alertRules.position))

export const setAlertRuleEnabled = async (db: Db, id: string, enabled: boolean) => {
  const [rule] = await db
    .update(alertRules)
    .set({ enabled })
    .where(eq(alertRules.id, id))
    .returning()
  if (!rule) throw notFound(`ไม่พบกฎการแจ้งเตือน ${id} รีเฟรชหน้าแล้วลองใหม่อีกครั้ง`)
  return rule
}
