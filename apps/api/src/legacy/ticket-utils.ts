// ตัวช่วยเรื่อง Ticket แบบเดิม (Legacy) เหลือแค่ re-export เพื่อให้ผู้เรียกใช้เดิมไม่พัง
// โค้ดจริงย้ายไปอยู่ที่ modules/tickets/format-ticket.ts แล้ว
// ห้ามเพิ่มโค้ดใหม่ในไฟล์นี้ ผู้เรียกใหม่ให้ import จาก modules/tickets/format-ticket โดยตรง

export {
  THAI_MONTHS,
  formatThaiDate,
  formatThaiTime,
  priorityLabel,
  sortByCodeDesc,
  statusLabel,
  tierLabel,
  toCsv,
  toTicketRow,
  validateTicket
} from '../modules/tickets/format-ticket'
