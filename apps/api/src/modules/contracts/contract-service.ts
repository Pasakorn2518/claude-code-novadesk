import { asc, eq } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { contracts, customers } from '../../db/schema'
import { notFound } from '../../lib/errors'

export const listContracts = (db: Db, filter: { customerId?: string } = {}) =>
  db
    .select()
    .from(contracts)
    .where(filter.customerId ? eq(contracts.customerId, filter.customerId) : undefined)
    .orderBy(asc(contracts.number))

export const getContract = async (db: Db, id: string) => {
  const [row] = await db
    .select({ contract: contracts, customer: customers })
    .from(contracts)
    .innerJoin(customers, eq(contracts.customerId, customers.id))
    .where(eq(contracts.id, id))
  if (!row) throw notFound(`ไม่พบสัญญารหัส ${id} ตรวจรหัสสัญญาอีกครั้ง`)
  return { ...row.contract, customer: { id: row.customer.id, name: row.customer.name } }
}

/** สัญญายังใช้งานอยู่ ณ วันที่ที่ระบุ (YYYY-MM-DD ตามเวลาประเทศไทย) */
export const isContractActive = (contract: { startDate: string; endDate: string }, date: string) =>
  contract.startDate <= date && date <= contract.endDate

const THAI_OFFSET_MS = 7 * 60 * 60 * 1000

/** วันที่ตามเวลาประเทศไทย (UTC+7) เป็น YYYY-MM-DD เช่น 2026-12-31T17:00Z → 2027-01-01 */
export const thaiDateOf = (instant: Date) =>
  new Date(instant.getTime() + THAI_OFFSET_MS).toISOString().slice(0, 10)
