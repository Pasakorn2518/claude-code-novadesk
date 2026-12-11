import type { Db } from '../../db/client'
import { holidays } from '../../db/schema'
import type { HolidaySet } from './sla-engine'

/** วันหยุดทั้งหมดในฐานข้อมูล (YYYY-MM-DD) ใช้กับสัญญาที่นับเฉพาะเวลาทำการ */
export const loadHolidays = async (db: Db): Promise<HolidaySet> => {
  const rows = await db.select({ date: holidays.date }).from(holidays)
  return new Set(rows.map((row) => row.date))
}
