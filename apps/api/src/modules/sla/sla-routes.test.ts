import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import type { Db } from '../../db/client'
import { seedReference, seedTickets } from '../../db/seed'
import { createTestDb, TEST_NOW } from '../../db/test-utils'

// ตัวอย่างเวลา TEST_NOW = พฤ. 3 ธ.ค. 2569 14:00 น. (เวลาไทย)
const PREMIUM_VEJTHARA = { customerId: 'cus-vejthara', contractId: 'ma-2569-014' }
const PREMIUM_NAPALAI = { customerId: 'cus-napalai-logis', contractId: 'ma-2569-003' }
const STANDARD_SRIAKSORN = { customerId: 'cus-sriaksorn', contractId: 'ma-2569-021' }

let db: Db
let app: ReturnType<typeof createApp>

beforeEach(async () => {
  db = createTestDb()
  await seedReference(db)
  await seedTickets(
    db,
    [
      {
        // เกิน: Premium ตอบรับช้าไป 5 นาที ยังไม่มีช่าง
        code: 'ND-3001',
        ...PREMIUM_VEJTHARA,
        title: 'เกินตอบรับ',
        priority: 2,
        status: 'new',
        reportedAgo: 20
      },
      {
        // ใกล้เกิน: เหลือ 3 นาที จะเกินภายใน 1 ชม. และยังไม่มีช่าง
        code: 'ND-3002',
        ...PREMIUM_NAPALAI,
        title: 'ใกล้เกินตอบรับ',
        priority: 2,
        status: 'new',
        reportedAgo: 12
      },
      {
        // ปกติ: Standard ตอบรับ 22 นาทีของ 30 ยังเหลือ 8 (แต่จะเกินภายใน 1 ชม.)
        code: 'ND-3003',
        ...STANDARD_SRIAKSORN,
        title: 'ปกติ',
        priority: 3,
        status: 'new',
        reportedAgo: 22
      },
      {
        // หยุดนับ
        code: 'ND-3004',
        ...PREMIUM_NAPALAI,
        title: 'รอลูกค้า',
        priority: 3,
        status: 'waiting_customer',
        pausedReason: 'รออนุมัติ Downtime',
        reportedAgo: 300,
        ackAfter: 5
      },
      {
        // ปิดแล้ว ทันตาม SLA
        code: 'ND-3005',
        ...PREMIUM_NAPALAI,
        title: 'ปิดทัน',
        priority: 3,
        status: 'resolved',
        reportedAgo: 2 * 1440,
        ackAfter: 10,
        resolvedAfter: 180
      },
      {
        // ปิดแล้ว แต่ตอบรับช้า 40 นาที
        code: 'ND-3006',
        ...PREMIUM_VEJTHARA,
        title: 'ปิดแต่ตอบรับช้า',
        priority: 3,
        status: 'resolved',
        reportedAgo: 2 * 1440,
        ackAfter: 40,
        resolvedAfter: 180
      }
    ],
    TEST_NOW
  )
  app = createApp({ db, now: () => TEST_NOW })
})

describe('GET /api/sla/summary', () => {
  it('สรุป 4 ช่องของหน้า SLA วันนี้', async () => {
    const res = await app.request('/api/sla/summary')

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      compliance: { percent: 50, targetPercent: 95, resolved: 2, met: 1 },
      breachNow: { count: 1, longestOverdue: { code: 'ND-3001', text: '5 นาที' } },
      breachWithinHour: { count: 2, withoutEngineer: 2 },
      paused: { count: 1 }
    })
  })

  it('ยังไม่มี Ticket ที่ปิดใน 30 วัน อัตราทำได้เป็น null', async () => {
    const empty = createTestDb()
    await seedReference(empty)
    const res = await createApp({ db: empty, now: () => TEST_NOW }).request('/api/sla/summary')

    expect((await res.json()).compliance).toMatchObject({ percent: null, resolved: 0 })
  })
})

describe('GET /api/sla/attention', () => {
  it('แสดงเฉพาะที่เกินและใกล้เกิน เรียงตามเวลาที่เหลือ ไม่รวมปกติ หยุดนับ และปิดแล้ว', async () => {
    const body = await (await app.request('/api/sla/attention')).json()

    expect(body.items.map((t: { code: string }) => t.code)).toEqual(['ND-3001', 'ND-3002'])
    expect(body.items.map((t: { sla: { state: string } }) => t.sla.state)).toEqual([
      'breach',
      'risk'
    ])
    expect(body.total).toBe(2)
  })
})

describe('GET /api/sla/breaches-by-customer', () => {
  it('นับ Ticket ที่เกินอย่างน้อย 1 ขั้นแยกตามลูกค้า มากไปน้อย', async () => {
    const body = await (await app.request('/api/sla/breaches-by-customer')).json()

    expect(body.days).toBe(30)
    expect(body.items).toEqual([{ customerId: 'cus-vejthara', name: 'รพ.เวชธารา', count: 2 }])
  })

  it('days ไม่ถูกต้อง ตอบ 400 เป็นข้อความไทย', async () => {
    const res = await app.request('/api/sla/breaches-by-customer?days=0')

    expect(res.status).toBe(400)
    const { error } = await res.json()
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).toContain('อย่างน้อย 1 วัน')
  })
})

describe('กฎการแจ้งเตือน', () => {
  it('แสดง 4 กฎตามลำดับ', async () => {
    const body = await (await app.request('/api/sla/alert-rules')).json()

    expect(body.items).toHaveLength(4)
    expect(body.items.map((r: { enabled: boolean }) => r.enabled)).toEqual([
      true,
      true,
      true,
      false
    ])
  })

  it('เปิดปิดได้ทีละกฎ และกฎอื่นไม่เปลี่ยน', async () => {
    const patch = (id: string, enabled: unknown) =>
      app.request(`/api/sla/alert-rules/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled })
      })

    const res = await patch('rule-breach', false)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ id: 'rule-breach', enabled: false })
    await patch('rule-p1-premium-no-engineer', true)

    const { items } = await (await app.request('/api/sla/alert-rules')).json()
    expect(items.map((r: { enabled: boolean }) => r.enabled)).toEqual([true, true, false, true])
  })

  it('ไม่พบกฎ ตอบ 404', async () => {
    const res = await app.request('/api/sla/alert-rules/nope', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true })
    })

    expect(res.status).toBe(404)
    expect((await res.json()).error.code).toBe('NOT_FOUND')
  })

  it('enabled ไม่ใช่ true/false ตอบ 400', async () => {
    const res = await app.request('/api/sla/alert-rules/rule-breach', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: 'yes' })
    })

    expect(res.status).toBe(400)
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR')
  })
})
