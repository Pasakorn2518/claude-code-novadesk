import { describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import { seedReference, seedTickets } from '../../db/seed'
import { createTestDb, TEST_NOW } from '../../db/test-utils'

// SLA ที่แสดงบนคิวงาน (AC-6) ตรวจผ่าน API ด้วย SLA Engine (modules/sla) ที่นับเวลาทำการของ Standard และ Basic
// หมายเหตุ: Standard และ Basic ยังนับตามนาฬิกาปกติ (ดู "ข้อจำกัดที่ต้องรู้" ในแผน)

const CONTRACT = {
  premium: { customerId: 'cus-vejthara', contractId: 'ma-2569-014' },
  standard: { customerId: 'cus-sriaksorn', contractId: 'ma-2569-021' },
  basic: { customerId: 'cus-weerawat-law', contractId: 'ma-2569-027' }
} as const

type Case = {
  name: string
  tier: keyof typeof CONTRACT
  priority?: number
  status?: 'new' | 'acknowledged' | 'waiting_customer'
  requiresOnsite?: boolean
  reportedAgo: number
  ackAfter?: number
  expected: { state: string; stage: string | null; remainingMinutes: number; label?: string }
}

const cases: Case[] = [
  {
    name: 'Premium ตอบรับ ok',
    tier: 'premium',
    reportedAgo: 5,
    expected: { state: 'ok', stage: 'ack', remainingMinutes: 10, label: 'ตอบรับ เหลือ 10 นาที' }
  },
  {
    name: 'Premium ตอบรับ เหลือ 4 จาก 15 ยัง ok',
    tier: 'premium',
    reportedAgo: 11,
    expected: { state: 'ok', stage: 'ack', remainingMinutes: 4 }
  },
  {
    name: 'Premium ตอบรับ เหลือ 3 จาก 15 (ต่ำกว่า 25%) risk',
    tier: 'premium',
    reportedAgo: 12,
    expected: { state: 'risk', stage: 'ack', remainingMinutes: 3 }
  },
  {
    name: 'Premium ตอบรับ เหลือ 0 breach',
    tier: 'premium',
    reportedAgo: 15,
    expected: { state: 'breach', stage: 'ack', remainingMinutes: 0 }
  },
  {
    name: 'Premium ตอบรับ เกิน 5 นาที breach',
    tier: 'premium',
    reportedAgo: 20,
    expected: { state: 'breach', stage: 'ack', remainingMinutes: -5, label: 'ตอบรับ เกิน 5 นาที' }
  },
  {
    name: 'Premium ถึงหน้างาน เหลือ 31 จาก 120 ok',
    tier: 'premium',
    requiresOnsite: true,
    status: 'acknowledged',
    ackAfter: 5,
    reportedAgo: 89,
    expected: { state: 'ok', stage: 'onsite', remainingMinutes: 31 }
  },
  {
    name: 'Premium ถึงหน้างาน เหลือ 30 จาก 120 (พอดี 25%) risk',
    tier: 'premium',
    requiresOnsite: true,
    status: 'acknowledged',
    ackAfter: 5,
    reportedAgo: 90,
    expected: {
      state: 'risk',
      stage: 'onsite',
      remainingMinutes: 30,
      label: 'ถึงหน้างาน เหลือ 30 นาที'
    }
  },
  {
    name: 'Standard ตอบรับ เหลือ 8 จาก 30 ok',
    tier: 'standard',
    reportedAgo: 22,
    expected: { state: 'ok', stage: 'ack', remainingMinutes: 8 }
  },
  {
    name: 'Standard ตอบรับ เหลือ 7 จาก 30 risk',
    tier: 'standard',
    reportedAgo: 23,
    expected: { state: 'risk', stage: 'ack', remainingMinutes: 7 }
  },
  {
    name: 'Standard ตอบรับ เกิน breach',
    tier: 'standard',
    reportedAgo: 40,
    expected: { state: 'breach', stage: 'ack', remainingMinutes: -10 }
  },
  {
    name: 'Basic ตอบรับ เหลือ 31 จาก 120 ok',
    tier: 'basic',
    reportedAgo: 89,
    expected: { state: 'ok', stage: 'ack', remainingMinutes: 31 }
  },
  {
    name: 'Basic ตอบรับ เหลือ 30 จาก 120 (พอดี 25%) risk',
    tier: 'basic',
    reportedAgo: 90,
    expected: { state: 'risk', stage: 'ack', remainingMinutes: 30 }
  },
  {
    name: 'Basic ตอบรับ เกิน breach',
    tier: 'basic',
    reportedAgo: 130,
    expected: { state: 'breach', stage: 'ack', remainingMinutes: -10 }
  },
  {
    name: 'P4 Premium ไม่มีขั้นถึงหน้างาน แก้ไขเสร็จภายใน 3 วันทำการ',
    tier: 'premium',
    priority: 4,
    requiresOnsite: true,
    status: 'acknowledged',
    ackAfter: 5,
    reportedAgo: 1440,
    expected: {
      state: 'ok',
      stage: 'resolve',
      remainingMinutes: 1080,
      label: 'แก้ไขเสร็จ เหลือ 2 วันทำการ'
    }
  },
  {
    name: 'P4 Basic แก้ไขเสร็จภายใน 3 วัน',
    tier: 'basic',
    priority: 4,
    status: 'acknowledged',
    ackAfter: 5,
    reportedAgo: 1440,
    expected: { state: 'ok', stage: 'resolve', remainingMinutes: 1080 }
  },
  {
    name: 'P4 Standard เกิน 3 วันทำการ breach',
    tier: 'standard',
    priority: 4,
    status: 'acknowledged',
    ackAfter: 5,
    reportedAgo: 4400,
    expected: { state: 'breach', stage: 'resolve', remainingMinutes: -80 }
  },
  {
    name: 'รอลูกค้า หยุดนับ',
    tier: 'premium',
    status: 'waiting_customer',
    ackAfter: 5,
    reportedAgo: 30,
    expected: { state: 'paused', stage: 'resolve', remainingMinutes: 330, label: 'หยุดนับ' }
  }
]

describe('SLA ที่แสดงบนคิวงาน (AC-6)', () => {
  it.each(cases)('$name', async (c) => {
    const db = createTestDb()
    await seedReference(db)
    await seedTickets(
      db,
      [
        {
          code: 'ND-3000',
          ...CONTRACT[c.tier],
          title: 'ทดสอบ SLA',
          priority: c.priority ?? 2,
          status: c.status ?? 'new',
          requiresOnsite: c.requiresOnsite ?? false,
          pausedReason: c.status === 'waiting_customer' ? 'รออนุมัติ Downtime' : null,
          reportedAgo: c.reportedAgo,
          ackAfter: c.ackAfter
        }
      ],
      TEST_NOW
    )
    const app = createApp({ db, now: () => TEST_NOW })

    const { items } = await (await app.request('/api/tickets')).json()

    expect(items).toHaveLength(1)
    expect(items[0].sla).toMatchObject(c.expected)
  })
})
