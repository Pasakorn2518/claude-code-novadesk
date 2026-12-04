import { desc, sql } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { tickets } from '../../db/schema'

const PREFIX = 'ND-'

/**
 * หาเลข Ticket ถัดไปจากเลขล่าสุดในระบบ เช่น ND-2044 → ND-2045
 * เรียงตามค่าตัวเลขของเลข (ไม่ใช่ข้อความ) ไม่เช่นนั้น ND-999 จะอยู่หลัง ND-1000
 */
export const nextTicketCode = async (db: Db) => {
  const [last] = await db
    .select({ code: tickets.code })
    .from(tickets)
    .orderBy(desc(sql`cast(substr(${tickets.code}, ${PREFIX.length + 1}) as integer)`))
    .limit(1)
  if (!last) return `${PREFIX}1`
  const lastNumber = Number(last.code.slice(PREFIX.length))
  return `${PREFIX}${lastNumber + 1}`
}
