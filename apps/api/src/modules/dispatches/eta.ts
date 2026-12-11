import type { EngineerStatus } from '../../db/schema'

// ฟังก์ชันล้วน (ไม่แตะฐานข้อมูล) สำหรับคำนวณ ETA ของช่าง ตามหัวข้อ 4 ของ docs/specs/dispatch.md

const EARTH_RADIUS_KM = 6371
const SPEED_KMH = 30
const PREP_AVAILABLE_MINUTES = 10
const PREP_BUSY_MINUTES = 40

export type GeoPoint = { lat: number; lng: number }

const toRadians = (degrees: number) => (degrees * Math.PI) / 180

/** ระยะทางเป็นกิโลเมตรระหว่าง 2 จุด (Haversine, รัศมีโลก 6371 กม.) */
export const haversineKm = (a: GeoPoint, b: GeoPoint): number => {
  const dLat = toRadians(b.lat - a.lat)
  const dLng = toRadians(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** ETA (นาที) = ปัดขึ้น(กม. ÷ 30 × 60) + เตรียมตัว 10 นาทีถ้าช่างว่าง หรือ 40 นาทีถ้าทำงานอื่น */
export const calcEtaMinutes = ({
  distanceKm,
  engineerStatus
}: {
  distanceKm: number
  engineerStatus: EngineerStatus
}): number => {
  const travelMinutes = Math.ceil((distanceKm * 60) / SPEED_KMH)
  const prepMinutes = engineerStatus === 'available' ? PREP_AVAILABLE_MINUTES : PREP_BUSY_MINUTES
  return travelMinutes + prepMinutes
}

/** ทัน SLA เมื่อ ETA ไม่เกินเวลาที่เหลือ ถ้าไม่ทันบอกจำนวนนาทีที่สาย */
export const evaluateFit = (
  etaMinutes: number,
  remainingMinutes: number
): { fitsSla: boolean; lateByMinutes: number } => {
  const fitsSla = etaMinutes <= remainingMinutes
  return { fitsSla, lateByMinutes: fitsSla ? 0 : etaMinutes - remainingMinutes }
}

type Rankable = { engineerId: string; etaMinutes: number; sameCustomer: boolean; fitsSla: boolean }

/** ช่างลูกค้ารายเดียวกันที่ทัน SLA ก่อน แล้วเรียง ETA น้อยไปมาก เท่ากันเรียงตาม engineerId */
export const rankSuggestions = <T extends Rankable>(items: T[]): T[] => {
  const group = (item: Rankable) => (item.sameCustomer && item.fitsSla ? 0 : 1)
  return [...items].sort(
    (a, b) =>
      group(a) - group(b) ||
      a.etaMinutes - b.etaMinutes ||
      (a.engineerId < b.engineerId ? -1 : a.engineerId > b.engineerId ? 1 : 0)
  )
}
