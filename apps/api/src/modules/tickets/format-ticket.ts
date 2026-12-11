import type { ContractTier, TicketStatus } from '../../db/schema'
import { calcSla } from '../../legacy/sla'

// ย้ายมาจาก legacy/ticket-utils.ts (ใส่ Type ครบและแยกเป็นฟังก์ชันเล็ก) โดยไม่เปลี่ยนพฤติกรรม
// พฤติกรรมเดิมที่ดูเหมือนบั๊กยังคงไว้โดยตั้งใจ ดูรายการใน legacy/ticket-utils.test.ts
// ฟังก์ชันรับ unknown ในจุดที่โค้ดเดิมรับค่าอะไรก็ได้ เพื่อไม่ให้ผู้เรียกเดิมพัง

export const THAI_MONTHS: readonly string[] = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.'
]

// ---------- ข้อความไทยของสถานะ ระดับความสำคัญ และระดับสัญญา ----------

/** สถานะเป็นข้อความไทย ค่าที่ไม่รู้จักคืนค่าเดิมกลับไปตรง ๆ */
export function statusLabel(status: TicketStatus): string
export function statusLabel<T>(status: T): T | string
export function statusLabel(status: unknown): unknown {
  switch (status) {
    case 'new':
      return 'ใหม่'
    case 'acknowledged':
      return 'ตอบรับแล้ว'
    case 'in_progress':
      return 'กำลังแก้ไข'
    case 'en_route':
      return 'ช่างกำลังเดินทาง'
    case 'waiting_customer':
      return 'รอลูกค้า'
    case 'resolved':
      return 'แก้ไขแล้ว'
    default:
      return status
  }
}

/** P1-P4 เป็นข้อความไทย ค่านอกช่วงได้ "P" ตามด้วยค่าที่รับมา */
export function priorityLabel(p: unknown): string {
  // พฤติกรรมเดิม: เทียบด้วย == จึงรับ '1' เหมือน 1
  if (p == 1) return 'P1 วิกฤต'
  if (p == 2) return 'P2 สูง'
  if (p == 3) return 'P3 ปานกลาง'
  if (p == 4) return 'P4 คำขอบริการ'
  return `P${p}`
}

/** ระดับสัญญาเป็นชื่อแสดงผล ค่าที่ไม่รู้จักคืนค่าเดิมกลับไปตรง ๆ */
export function tierLabel(tier: ContractTier): string
export function tierLabel<T>(tier: T): T | string
export function tierLabel(tier: unknown): unknown {
  // พฤติกรรมเดิม: เทียบด้วย == เช่นเดียวกับ priorityLabel
  if (tier == 'premium') return 'Premium'
  if (tier == 'standard') return 'Standard'
  if (tier == 'basic') return 'Basic'
  return tier
}

// ---------- วันที่และเวลาแบบไทย (UTC+7) ----------

const THAI_OFFSET_MS = 7 * 60 * 60 * 1000

const pad2 = (n: number): string => (n < 10 ? `0${n}` : `${n}`)

/** เลื่อนเวลาไป UTC+7 แล้วอ่านด้วย getUTC* ได้เป็นเวลาไทย */
const shiftToThai = (d: Date): Date => new Date(d.getTime() + THAI_OFFSET_MS)

/**
 * พฤติกรรมเดิม: สตริงยาว 10 ตัวถูกถือเป็น YYYY-MM-DD ของเวลาไทยโดยไม่ตรวจรูปแบบ
 * ค่าอื่นส่งให้ new Date ตรง ๆ ถ้าอ่านไม่ได้จะได้ Invalid Date
 */
const parseThaiDateInput = (value: unknown): Date =>
  typeof value === 'string' && value.length === 10
    ? new Date(`${value}T00:00:00+07:00`)
    : new Date(value as string | number | Date)

/** วันที่แบบไทย เช่น 30 ก.ย. 2569 ค่าว่างคืนสตริงว่าง */
export function formatThaiDate(value: unknown): string {
  if (!value) return ''
  const th = shiftToThai(parseThaiDateInput(value))
  return `${th.getUTCDate()} ${THAI_MONTHS[th.getUTCMonth()]} ${th.getUTCFullYear() + 543}`
}

/** เวลาแบบไทย เช่น 12:45 ค่าว่างคืนสตริงว่าง (สตริง 10 ตัวถูกอ่านเป็น UTC ตามพฤติกรรมเดิม) */
export function formatThaiTime(value: unknown): string {
  if (!value) return ''
  const th = shiftToThai(new Date(value as string | number | Date))
  return `${pad2(th.getUTCHours())}:${pad2(th.getUTCMinutes())}`
}

// ---------- แถวของรายการ Ticket ----------

/** ผล SLA ที่ได้จาก calcSla (ยังเป็น legacy/sla จนกว่าจะแทนที่ด้วย SLA Engine) */
export type TicketRowSla = ReturnType<typeof calcSla>

// ฟิลด์ที่ toTicketRow อ่านจาก Query แบบ Join ทุกฟิลด์เป็น optional เพราะโค้ดเดิมไม่ตรวจโครงสร้าง
// และโยน TypeError เมื่อ ticket หรือ contract หาย (ดู legacy/ticket-utils.test.ts)
export interface TicketRowTicketSource {
  id: number | string
  code: string
  title: string
  priority: number
  status: string
  requiresOnsite?: boolean | number | null
  reportedAt: string | null
  acknowledgedAt?: string | null
  onsiteAt?: string | null
  pausedReason?: string | null
}

export interface TicketRowSource {
  ticket?: TicketRowTicketSource
  customer?: { id: string; name: string }
  contract?: { id: string; number: string; tier: string }
  engineer?: { id: string | null; name: string | null; initials: string | null } | null
}

export interface TicketRowEngineer {
  id: string
  name: string | null
  initials: string | null
}

export interface TicketRow {
  id: number | string
  code: string
  title: string
  priority: number
  priorityLabel: string
  status: string
  statusLabel: string
  requiresOnsite: boolean
  reportedAt: string | null
  reportedAtText: string
  customer: { id: string; name: string }
  contract: { id: string; number: string; tier: string; tierLabel: string }
  engineer: TicketRowEngineer | null
  sla: TicketRowSla
}

/** เฉพาะช่างที่มี id ช่างที่ id ว่างถือว่าไม่มีช่าง */
const pickEngineer = (engineer: TicketRowSource['engineer']): TicketRowEngineer | null =>
  engineer?.id ? { id: engineer.id, name: engineer.name, initials: engineer.initials } : null

/** ประกอบแถวของรายการ Ticket ให้หน้าเว็บ (row มาจาก Query แบบ Join) */
export function toTicketRow(row: TicketRowSource, now?: Date | string | number): TicketRow {
  // พฤติกรรมเดิม: row ที่ไม่มี ticket หรือ contract โยน TypeError ตอนอ่านฟิลด์
  const t = row.ticket as TicketRowTicketSource
  const customer = row.customer as NonNullable<TicketRowSource['customer']>
  const contract = row.contract as NonNullable<TicketRowSource['contract']>
  const sla = calcSla(t, contract.tier, now)
  return {
    id: t.id,
    code: t.code,
    title: t.title,
    priority: t.priority,
    priorityLabel: priorityLabel(t.priority),
    status: t.status,
    statusLabel: statusLabel(t.status),
    requiresOnsite: Boolean(t.requiresOnsite),
    reportedAt: t.reportedAt,
    reportedAtText: `${formatThaiDate(t.reportedAt)} ${formatThaiTime(t.reportedAt)}`,
    customer: { id: customer.id, name: customer.name },
    contract: {
      id: contract.id,
      number: contract.number,
      tier: contract.tier,
      tierLabel: tierLabel(contract.tier)
    },
    engineer: pickEngineer(row.engineer),
    sla
  }
}

// ---------- ตรวจข้อมูลแบบเดิม ----------

const MAX_TITLE_LENGTH = 200

/** ข้อมูลที่ validateTicket ตรวจ ทุกฟิลด์เป็น unknown เพราะโค้ดเดิมใช้ก่อนมี Zod */
export interface TicketDraft {
  title?: unknown
  customerId?: unknown
  contractId?: unknown
  priority?: unknown
}

const titleErrors = (title: unknown): string[] => {
  const errors: string[] = []
  // พฤติกรรมเดิม: title ที่ไม่ใช่สตริงแต่เป็นค่า truthy โยน TypeError ตอนเรียก trim()
  if (!title || (title as string).trim() === '') errors.push('ต้องระบุเรื่อง')
  // พฤติกรรมเดิม: นับความยาวก่อนตัดช่องว่าง
  if (title && (title as string).length > MAX_TITLE_LENGTH) {
    errors.push(`เรื่องยาวเกิน ${MAX_TITLE_LENGTH} ตัวอักษร`)
  }
  return errors
}

const priorityErrors = (priority: unknown): string[] => {
  // พฤติกรรมเดิม: null ก็ถือว่าไม่ได้ระบุ ตรวจแค่ช่วง 1-4 ไม่ตรวจชนิดหรือจำนวนเต็ม
  // และค่าที่ไม่ใช่ตัวเลขเทียบแล้วได้ false จึงผ่านการตรวจ
  if (priority === undefined || priority === null) return ['ต้องระบุระดับความสำคัญ']
  if ((priority as number) < 1 || (priority as number) > 4) {
    return ['ระดับความสำคัญต้องเป็น 1-4']
  }
  return []
}

/** ตรวจข้อมูลแบบเดิม (ก่อนใช้ Zod) คืนรายการข้อความ Error */
export function validateTicket(data: TicketDraft | null | undefined): string[] {
  if (!data) return ['ไม่มีข้อมูล']
  return [
    ...titleErrors(data.title),
    ...(data.customerId ? [] : ['ต้องระบุลูกค้า']),
    ...(data.contractId ? [] : ['ต้องระบุสัญญา']),
    ...priorityErrors(data.priority)
  ]
}

// ---------- Export CSV และการเรียง ----------

/** แถวที่ toCsv ใช้ (TicketRow ใช้ได้) */
export interface CsvRow {
  code: string
  title: unknown
  customer: { name: string }
  contract: { number: string; tier: string }
  priority: unknown
  status: unknown
  sla: { label: string }
}

const CSV_HEADER = 'code,title,customer,contract,tier,priority,status,sla\n'

/**
 * พฤติกรรมเดิม: ครอบและ escape เครื่องหมายคำพูดเฉพาะ title ฟิลด์อื่นไม่ถูก escape
 * และไม่กัน CSV injection ค่าที่ขาดถูกพิมพ์เป็นคำว่า undefined
 */
const toCsvLine = (r: CsvRow): string => {
  const title = `${r.title}`.replace(/"/g, '""')
  return `${r.code},"${title}",${r.customer.name},${r.contract.number},${r.contract.tier},${r.priority},${r.status},${r.sla.label}\n`
}

/** Export รายการ Ticket เป็น CSV (ใช้โดยสคริปต์รายงานภายนอก) */
export function toCsv(rows: CsvRow[]): string {
  return CSV_HEADER + rows.map(toCsvLine).join('')
}

/**
 * เรียงตามรหัส Ticket จากใหม่ไปเก่า
 * พฤติกรรมเดิม: เทียบเป็นข้อความ (ND-999 มาก่อน ND-1000) และเรียงใน array เดิม ไม่สร้างสำเนา
 */
export function sortByCodeDesc<T extends { code: string }>(rows: T[]): T[] {
  return rows.sort((a, b) => (a.code < b.code ? 1 : a.code > b.code ? -1 : 0))
}
