import type { ContractTier } from '../../db/schema'
import {
  BUSINESS_CLOSE_MINUTE,
  BUSINESS_DAY_MINUTES,
  BUSINESS_OPEN_MINUTE,
  RISK_RATIO,
  STAGE_NAMES,
  stageTarget,
  type SlaStage
} from './sla-targets'

export type SlaState = 'ok' | 'risk' | 'breach' | 'paused'

/** ข้อมูลของ Ticket ที่ Engine ต้องใช้ (เวลาเป็น ISO 8601 UTC ตามที่เก็บในฐานข้อมูล) */
export type SlaTicket = {
  tier: ContractTier
  priority: number
  requiresOnsite: boolean
  status: string
  pausedReason: string | null
  reportedAt: string
  acknowledgedAt: string | null
  onsiteAt: string | null
  resolvedAt: string | null
}

export type SlaResult = {
  stage: SlaStage | null
  stageName: string
  state: SlaState
  /** นาทีที่เหลือ (ติดลบ = เกิน) นับตามหน่วยของ SLA ขั้นนั้น (ทำการหรือนาฬิกาปกติ) */
  remainingMinutes: number
  usedPercent: number
  label: string
  target: string
}

/** วันที่ที่ไม่นับเป็นวันทำการ รูปแบบ YYYY-MM-DD ตามเวลาไทย */
export type HolidaySet = ReadonlySet<string>

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS
const THAI_OFFSET_MS = 7 * 60 * MINUTE_MS

/**
 * จำนวนนาทีทำการระหว่าง from ถึง to (08:30-17:30 จันทร์-ศุกร์ ตามเวลาไทย ไม่นับวันหยุด)
 * ถ้า to ไม่หลัง from คืน 0
 */
export const businessMinutesBetween = (from: Date, to: Date, holidays: HolidaySet): number => {
  const start = from.getTime() + THAI_OFFSET_MS
  const end = to.getTime() + THAI_OFFSET_MS
  if (end <= start) return 0

  let total = 0
  for (let day = Math.floor(start / DAY_MS); day <= Math.floor(end / DAY_MS); day += 1) {
    const dayStart = day * DAY_MS
    const date = new Date(dayStart)
    const weekday = date.getUTCDay()
    if (weekday === 0 || weekday === 6 || holidays.has(date.toISOString().slice(0, 10))) continue

    const open = dayStart + BUSINESS_OPEN_MINUTE * MINUTE_MS
    const close = dayStart + BUSINESS_CLOSE_MINUTE * MINUTE_MS
    const overlap = Math.min(end, close) - Math.max(start, open)
    if (overlap > 0) total += overlap / MINUTE_MS
  }
  return Math.round(total)
}

/**
 * ข้อความระยะเวลา แสดงไม่เกิน 2 หน่วย
 * นับเฉพาะเวลาทำการ: "2 ชม. ทำการ", "2 วันทำการ", "1 วันทำการ 1 ชม." (ต่ำกว่า 1 ชม. ไม่ใส่ "ทำการ")
 */
export const formatDuration = (minutes: number, business: boolean): string => {
  const m = Math.abs(Math.round(minutes))
  if (business) {
    const days = Math.floor(m / BUSINESS_DAY_MINUTES)
    const hours = Math.floor((m % BUSINESS_DAY_MINUTES) / 60)
    const mins = m % 60
    if (days > 0) return hours > 0 ? `${days} วันทำการ ${hours} ชม.` : `${days} วันทำการ`
    if (hours > 0) return `${hours} ชม.${mins > 0 ? ` ${mins} นาที` : ''} ทำการ`
    return `${mins} นาที`
  }
  const days = Math.floor(m / 1440)
  const hours = Math.floor((m % 1440) / 60)
  const mins = m % 60
  if (days > 0) return hours > 0 ? `${days} วัน ${hours} ชม.` : `${days} วัน`
  if (hours > 0) return mins > 0 ? `${hours} ชม. ${mins} นาที` : `${hours} ชม.`
  return `${mins} นาที`
}

/** ขั้นถัดไปของ Ticket (null = แก้ไขแล้ว) */
export const nextStage = (t: SlaTicket): SlaStage | null => {
  if (t.status === 'resolved') return null
  if (!t.acknowledgedAt) return 'ack'
  if (t.priority !== 4 && t.requiresOnsite && !t.onsiteAt) return 'onsite'
  return 'resolve'
}

const elapsedMinutes = (from: Date, to: Date, business: boolean, holidays: HolidaySet): number =>
  business
    ? businessMinutesBetween(from, to, holidays)
    : Math.max(0, Math.round((to.getTime() - from.getTime()) / MINUTE_MS))

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** SLA ของขั้นถัดไป ณ เวลา now */
export const calcSla = (ticket: SlaTicket, holidays: HolidaySet, now: Date): SlaResult => {
  const stage = nextStage(ticket)
  if (!stage) {
    return {
      stage: null,
      stageName: '',
      state: 'ok',
      remainingMinutes: 0,
      usedPercent: 100,
      label: 'แก้ไขแล้ว',
      target: ''
    }
  }

  const { minutes: target, business } = stageTarget(ticket.tier, ticket.priority, stage)
  const used = elapsedMinutes(new Date(ticket.reportedAt), now, business, holidays)
  const remaining = target - used
  const usedPercent = clamp(Math.round((used / target) * 100), 0, 100)
  const base = { stage, stageName: STAGE_NAMES[stage], remainingMinutes: remaining, usedPercent }

  if (ticket.status === 'waiting_customer') {
    return {
      ...base,
      state: 'paused',
      label: 'หยุดนับ',
      target: ticket.pausedReason || 'รอลูกค้า'
    }
  }

  const state: SlaState =
    remaining <= 0 ? 'breach' : remaining <= target * RISK_RATIO ? 'risk' : 'ok'
  const verb = remaining <= 0 ? 'เกิน' : 'เหลือ'
  return {
    ...base,
    state,
    label: `${STAGE_NAMES[stage]} ${verb} ${formatDuration(remaining, business)}`,
    target: `SLA ${formatDuration(target, business)}`
  }
}

/**
 * ขั้นที่เกิน SLA ของ Ticket: ขั้นที่ทำเสร็จแล้วแต่ใช้เวลาเกินเป้า
 * และขั้นปัจจุบันที่ยังไม่เสร็จแต่เกินเป้าไปแล้ว (ขั้นถึงหน้างานนับเฉพาะ Ticket ที่ต้องไปหน้างานและไม่ใช่ P4)
 */
export const breachedStages = (ticket: SlaTicket, holidays: HolidaySet, now: Date): SlaStage[] => {
  const reported = new Date(ticket.reportedAt)
  const done: Array<[SlaStage, string | null]> = [
    ['ack', ticket.acknowledgedAt],
    ['onsite', ticket.priority !== 4 && ticket.requiresOnsite ? ticket.onsiteAt : null],
    ['resolve', ticket.resolvedAt]
  ]
  const current = nextStage(ticket)
  const stages: SlaStage[] = []
  for (const [stage, completedAt] of done) {
    const { minutes, business } = stageTarget(ticket.tier, ticket.priority, stage)
    const end = completedAt ? new Date(completedAt) : stage === current ? now : null
    if (!end) continue
    if (ticket.status === 'waiting_customer' && !completedAt) continue
    const elapsed = elapsedMinutes(reported, end, business, holidays)
    // ขั้นที่ทำเสร็จแล้ว เกินเมื่อใช้เวลามากกว่าเป้า ขั้นที่ค้างอยู่ เกินเมื่อเวลาเหลือศูนย์ (ตรงกับ calcSla)
    if (completedAt ? elapsed > minutes : elapsed >= minutes) stages.push(stage)
  }
  return stages
}
