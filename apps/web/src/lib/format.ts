// ตัวช่วยแสดงวันเวลาและระยะเวลาเป็นภาษาไทย (เวลาไทย UTC+7)

const TIME_ZONE = 'Asia/Bangkok'

const timeFormat = new Intl.DateTimeFormat('th-TH', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})
const dayKeyFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE })
const shortDateFormat = new Intl.DateTimeFormat('th-TH', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short'
})
const fullDateFormat = new Intl.DateTimeFormat('th-TH-u-ca-buddhist', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric'
})

/** 12:45 */
export const formatTime = (value: Date | string): string => timeFormat.format(new Date(value))

/** 12:45 ถ้าเป็นวันนี้ ไม่ใช่วันนี้ใส่วันที่นำหน้า เช่น 4 ธ.ค. 12:45 */
export const formatTimeNear = (value: Date | string, now: Date): string => {
  const date = new Date(value)
  if (dayKeyFormat.format(date) === dayKeyFormat.format(now)) return formatTime(date)
  return `${shortDateFormat.format(date)} ${formatTime(date)}`
}

/** 31 มี.ค. 2570 (รับ YYYY-MM-DD) */
export const formatThaiDate = (value: string): string =>
  fullDateFormat.format(new Date(`${value}T00:00:00+07:00`))

/** "วันนี้ 12:45" หรือ "4 ธ.ค. 12:45" */
export const formatReported = (value: string, now: Date): string => {
  const date = new Date(value)
  return dayKeyFormat.format(date) === dayKeyFormat.format(now)
    ? `วันนี้ ${formatTime(date)}`
    : `${shortDateFormat.format(date)} ${formatTime(date)}`
}

const HOUR = 60
const DAY = 24 * 60

/** ระยะเวลาไม่เกิน 2 หน่วย เช่น "25 นาที", "1 ชม. 15 นาที", "7 วัน 2 ชม." */
export const formatDuration = (minutes: number): string => {
  const m = Math.abs(Math.round(minutes))
  if (m >= DAY) {
    const d = Math.floor(m / DAY)
    const h = Math.floor((m % DAY) / HOUR)
    return h > 0 ? `${d} วัน ${h} ชม.` : `${d} วัน`
  }
  if (m >= HOUR) {
    const h = Math.floor(m / HOUR)
    const r = m % HOUR
    return r > 0 ? `${h} ชม. ${r} นาที` : `${h} ชม.`
  }
  return `${m} นาที`
}

/** ชื่อต้นของช่าง ใช้ในปุ่มและ Toast ตาม design.md หัวข้อ 7 */
export const firstName = (name: string): string => name.split(' ')[0] || name

/** อักษรย่อ 2 ตัวจากชื่อผู้เขียน (ตัดวงเล็บท้ายชื่อออกก่อน) */
export const initialsOf = (name: string): string =>
  name
    .replace(/\(.*\)/, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
