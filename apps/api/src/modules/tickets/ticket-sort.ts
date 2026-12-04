type SortableTicket = {
  code: string
  status: string
  sla: { state: string; remainingMinutes: number }
}

const codeNumber = (code: string) => Number(code.slice('ND-'.length))

// 0 = นับอยู่ เรียงตามเวลาที่เหลือ, 1 = หยุดนับ (อยู่ท้าย), 2 = ปิดแล้ว
const group = (ticket: SortableTicket) =>
  ticket.status === 'resolved' ? 2 : ticket.sla.state === 'paused' ? 1 : 0

/**
 * ลำดับคิวงาน
 * - เวลาที่เหลือของ SLA ขั้นถัดไปน้อยไปมาก (ติดลบ = เกินเวลา อยู่บนสุด) เท่ากันเรียงตามเลข Ticket น้อยไปมาก
 * - Ticket ที่หยุดนับ (รอลูกค้า) อยู่ท้าย เรียงตามเลข Ticket น้อยไปมาก
 * - Ticket ที่ปิดแล้ว เรียงเลข Ticket ใหม่ไปเก่า
 * เทียบเลขเป็นตัวเลข ไม่ใช่ข้อความ เพื่อให้ ND-10000 มาหลัง ND-9999
 */
export const sortTickets = <T extends SortableTicket>(rows: T[]): T[] =>
  [...rows].sort((a, b) => {
    const ga = group(a)
    const gb = group(b)
    if (ga !== gb) return ga - gb
    if (ga === 2) return codeNumber(b.code) - codeNumber(a.code)
    if (ga === 0 && a.sla.remainingMinutes !== b.sla.remainingMinutes) {
      return a.sla.remainingMinutes - b.sla.remainingMinutes
    }
    return codeNumber(a.code) - codeNumber(b.code)
  })
