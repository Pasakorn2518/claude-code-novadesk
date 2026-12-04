import { describe, expect, it } from 'vitest'
import { tickets } from '../../db/schema'
import { seedReference } from '../../db/seed'
import { createTestDb, TEST_NOW } from '../../db/test-utils'
import { nextTicketCode } from './ticket-code'

describe('nextTicketCode เมื่อเลขเกิน 3 หลัก', () => {
  it('มี ND-1 ถึง ND-1000 แล้วเลขถัดไปคือ ND-1001', async () => {
    const db = createTestDb()
    await seedReference(db)
    await db.insert(tickets).values(
      Array.from({ length: 1000 }, (_, i) => ({
        code: `ND-${i + 1}`,
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        title: 'ตั๋วเก่า',
        priority: 3,
        reportedAt: TEST_NOW.toISOString()
      }))
    )

    expect(await nextTicketCode(db)).toBe('ND-1001')
  })
})
