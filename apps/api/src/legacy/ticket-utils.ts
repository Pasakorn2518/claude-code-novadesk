/* eslint-disable @typescript-eslint/no-explicit-any */
// ตัวช่วยเรื่อง Ticket แบบเดิม (Legacy) รวมหลายหน้าที่ไว้ในไฟล์เดียว
// - แปลงสถานะ ระดับความสำคัญ ระดับสัญญาเป็นข้อความไทย
// - จัดรูปแบบวันที่แบบพุทธศักราช
// - ประกอบข้อมูลแถวของรายการ Ticket ให้หน้าเว็บ
// - ตรวจข้อมูลแบบเดิม และ Export CSV (ยังมีคนใช้จากสคริปต์ภายนอก)
// ห้ามเพิ่มโค้ดใหม่ในไฟล์นี้ โมดูลใหม่ให้ทำตามรูปแบบใน src/modules/

import { calcSla, type HolidaySet } from '../modules/sla/sla-engine'

export const THAI_MONTHS = [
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

export function statusLabel(status: any) {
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

export function priorityLabel(p: any) {
  if (p == 1) return 'P1 วิกฤต'
  if (p == 2) return 'P2 สูง'
  if (p == 3) return 'P3 ปานกลาง'
  if (p == 4) return 'P4 คำขอบริการ'
  return 'P' + p
}

export function tierLabel(tier: any) {
  if (tier == 'premium') return 'Premium'
  if (tier == 'standard') return 'Standard'
  if (tier == 'basic') return 'Basic'
  return tier
}

// วันที่แบบไทย เช่น 30 ก.ย. 2569 (เวลาประเทศไทย UTC+7)
export function formatThaiDate(value: any) {
  if (!value) return ''
  let d: any
  if (typeof value == 'string' && value.length == 10) d = new Date(value + 'T00:00:00+07:00')
  else d = new Date(value)
  const th = new Date(d.getTime() + 7 * 60 * 60 * 1000)
  return th.getUTCDate() + ' ' + THAI_MONTHS[th.getUTCMonth()] + ' ' + (th.getUTCFullYear() + 543)
}

// เวลาแบบไทย เช่น 12:45
export function formatThaiTime(value: any) {
  if (!value) return ''
  const d = new Date(new Date(value).getTime() + 7 * 60 * 60 * 1000)
  const hh = d.getUTCHours() < 10 ? '0' + d.getUTCHours() : '' + d.getUTCHours()
  const mm = d.getUTCMinutes() < 10 ? '0' + d.getUTCMinutes() : '' + d.getUTCMinutes()
  return hh + ':' + mm
}

// ประกอบแถวของรายการ Ticket ให้หน้าเว็บ (row มาจาก Query แบบ Join)
export function toTicketRow(row: any, now: Date, holidays: HolidaySet) {
  const t = row.ticket
  // SLA คำนวณด้วย SLA Engine ใหม่ (modules/sla) แทน legacy/sla.ts เดิมที่ไม่รู้เวลาทำการ
  const sla: any = calcSla({ ...t, tier: row.contract.tier }, holidays, now)
  let engineer: any = null
  if (row.engineer && row.engineer.id) {
    engineer = { id: row.engineer.id, name: row.engineer.name, initials: row.engineer.initials }
  }
  return {
    id: t.id,
    code: t.code,
    title: t.title,
    priority: t.priority,
    priorityLabel: priorityLabel(t.priority),
    status: t.status,
    statusLabel: statusLabel(t.status),
    requiresOnsite: t.requiresOnsite ? true : false,
    reportedAt: t.reportedAt,
    reportedAtText: formatThaiDate(t.reportedAt) + ' ' + formatThaiTime(t.reportedAt),
    customer: { id: row.customer.id, name: row.customer.name },
    contract: {
      id: row.contract.id,
      number: row.contract.number,
      tier: row.contract.tier,
      tierLabel: tierLabel(row.contract.tier)
    },
    engineer: engineer,
    sla: sla
  }
}

// ตรวจข้อมูลแบบเดิม (ก่อนใช้ Zod) คืนรายการข้อความ Error
export function validateTicket(data: any) {
  const errors: any[] = []
  if (!data) {
    errors.push('ไม่มีข้อมูล')
    return errors
  }
  if (!data.title || data.title.trim() == '') errors.push('ต้องระบุเรื่อง')
  if (data.title && data.title.length > 200) errors.push('เรื่องยาวเกิน 200 ตัวอักษร')
  if (!data.customerId) errors.push('ต้องระบุลูกค้า')
  if (!data.contractId) errors.push('ต้องระบุสัญญา')
  if (data.priority == undefined) errors.push('ต้องระบุระดับความสำคัญ')
  else if (data.priority < 1 || data.priority > 4) errors.push('ระดับความสำคัญต้องเป็น 1-4')
  return errors
}

// Export รายการ Ticket เป็น CSV (ใช้โดยสคริปต์รายงานภายนอก)
export function toCsv(rows: any[]) {
  let out = 'code,title,customer,contract,tier,priority,status,sla\n'
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const title = ('' + r.title).replace(/"/g, '""')
    out +=
      r.code +
      ',"' +
      title +
      '",' +
      r.customer.name +
      ',' +
      r.contract.number +
      ',' +
      r.contract.tier +
      ',' +
      r.priority +
      ',' +
      r.status +
      ',' +
      r.sla.label +
      '\n'
  }
  return out
}

// เรียงตามรหัส Ticket จากใหม่ไปเก่า (เทียบเป็นข้อความ)
export function sortByCodeDesc(rows: any[]) {
  return rows.sort((a: any, b: any) => (a.code < b.code ? 1 : a.code > b.code ? -1 : 0))
}
