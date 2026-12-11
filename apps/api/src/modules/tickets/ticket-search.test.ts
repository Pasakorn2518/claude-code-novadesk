import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import type { Db } from '../../db/client'
import { tickets } from '../../db/schema'
import { createTestDb, seedBasic, TEST_NOW } from '../../db/test-utils'
import { eq } from 'drizzle-orm'
import { createTicket } from './ticket-service'

type Row = { code: string }

describe('GET /api/tickets ค้นหาและกรอง (AC-4)', () => {
  let db: Db
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  const search = async (query: string) => {
    const res = await app.request(`/api/tickets${query}`)
    return { res, body: await res.json() }
  }
  const codes = async (query: string) => {
    const { res, body } = await search(query)
    expect(res.status).toBe(200)
    expect(body.total).toBe(body.items.length)
    return body.items.map((t: Row) => t.code)
  }

  const add = (title: string, overrides: Partial<Parameters<typeof createTicket>[1]> = {}) =>
    createTicket(
      db,
      {
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        title,
        priority: 3,
        channel: 'phone',
        requiresOnsite: false,
        ...overrides
      },
      TEST_NOW
    )

  describe('ค้นด้วยคำค้น q', () => {
    it('เลข Ticket', async () => {
      expect(await codes('?q=ND-2042')).toEqual(['ND-2042'])
      expect(await codes('?q=2042')).toEqual(['ND-2042'])
    })

    it('เรื่อง', async () => {
      expect(await codes('?q=RAID')).toEqual(['ND-2038'])
      expect(await codes(`?q=${encodeURIComponent('ชลบุรี')}`)).toEqual(['ND-2040'])
    })

    it('ชื่อลูกค้า', async () => {
      expect(await codes(`?q=${encodeURIComponent('เวชธารา')}`)).toEqual(['ND-2038', 'ND-2042'])
    })

    it('เลขสัญญา', async () => {
      expect(await codes('?q=MA-2569-014')).toEqual(['ND-2038', 'ND-2042'])
    })

    it('ไม่สนตัวพิมพ์เล็กใหญ่', async () => {
      expect(await codes('?q=nd-2042')).toEqual(['ND-2042'])
      expect(await codes('?q=raid%20degraded')).toEqual(['ND-2038'])
      expect(await codes('?q=wi-fi')).toEqual(['ND-2042'])
    })

    it('ตัดช่องว่างหัวท้าย', async () => {
      expect(await codes('?q=%20%20nd-2042%20%20')).toEqual(['ND-2042'])
    })

    it('% และ _ เป็นตัวอักษรธรรมดา ไม่ใช่ตัวแทน', async () => {
      await add('CPU ใช้งาน 100% ตลอดเวลา')
      await add('ไฟล์ report_final เปิดไม่ได้')

      const percent = await codes('?q=%25')
      expect(percent).toHaveLength(1)
      const underscore = await codes('?q=_')
      expect(underscore).toHaveLength(1)
      expect(percent).not.toEqual(underscore)
    })

    it('ไม่พบ ได้รายการว่างและ total 0', async () => {
      const { res, body } = await search('?q=zzz-ไม่มีแน่นอน')

      expect(res.status).toBe(200)
      expect(body).toEqual({ items: [], total: 0 })
    })

    it('ค้นเฉพาะในชุดที่ยังไม่ปิด จนกว่าจะส่ง status=resolved', async () => {
      expect(await codes('?q=ND-2001')).toEqual([])
      expect(await codes('?q=ND-2001&status=resolved')).toEqual(['ND-2001'])
    })
  })

  describe('ตัวกรอง', () => {
    it('status', async () => {
      expect(await codes('?status=waiting_customer')).toEqual(['ND-2027'])
      expect(await codes('?status=new')).toEqual(['ND-2040'])
    })

    it('status=resolved ดูใบที่ปิดแล้ว', async () => {
      expect(await codes('?status=resolved')).toEqual(['ND-2001'])
    })

    it('tier', async () => {
      expect(await codes('?tier=premium')).toEqual(['ND-2038', 'ND-2042', 'ND-2044'])
      expect(await codes('?tier=standard')).toEqual(['ND-2040', 'ND-2027'])
      expect(await codes('?tier=basic')).toEqual([])
    })

    it('customerId', async () => {
      expect(await codes('?customerId=cus-vejthara')).toEqual(['ND-2038', 'ND-2042'])
    })

    it('ใช้หลายตัวกรองพร้อมกัน', async () => {
      expect(await codes('?q=vpn&tier=premium')).toEqual(['ND-2044'])
      expect(await codes('?q=vpn&tier=standard')).toEqual(['ND-2040'])
      expect(await codes('?customerId=cus-vejthara&status=acknowledged')).toEqual(['ND-2042'])
      expect(await codes('?customerId=cus-vejthara&tier=standard')).toEqual([])
    })

    it('ค่าว่างถือว่าไม่ส่ง', async () => {
      const all = await codes('')
      expect(all).toHaveLength(5)
      expect(await codes('?q=&status=&tier=&customerId=')).toEqual(all)
      expect(await codes('?q=%20%20')).toEqual(all)
    })

    it.each(['status', 'tier'])('%s ที่ไม่รู้จักได้ 400 ข้อความไทย', async (key) => {
      const { res, body } = await search(`?${key}=foo`)

      expect(res.status).toBe(400)
      expect(body.error.code).toBe('VALIDATION_ERROR')
      expect(body.error.message).toMatch(/[ก-๙]/)
    })
  })

  describe('ลำดับ', () => {
    it('เหลือน้อยไปมาก เกินเวลา (ติดลบ) อยู่บนสุด หยุดนับอยู่ท้าย', async () => {
      const { body } = await search('')
      const remaining = body.items.map(
        (t: { sla: { remainingMinutes: number } }) => t.sla.remainingMinutes
      )

      // ND-2027 หยุดนับ แม้ค่าติดลบมากที่สุดก็ต้องอยู่ท้าย
      expect(body.items.map((t: Row) => t.code)).toEqual([
        'ND-2038',
        'ND-2040',
        'ND-2042',
        'ND-2044',
        'ND-2027'
      ])
      expect(remaining.slice(0, 4)).toEqual([-10, 6, 25, 1080])
      expect(remaining[4]).toBeLessThan(0)
    })

    it('เวลาเหลือเท่ากันเรียงตามเลข Ticket น้อยไปมากแบบตัวเลข', async () => {
      const a = await add('ทดสอบ A')
      const b = await add('ทดสอบ B')
      const { body } = await search('?q=ทดสอบ')

      expect(body.items.map((t: Row) => t.code)).toEqual([a.code, b.code])
      expect(body.items[0].sla.remainingMinutes).toBe(body.items[1].sla.remainingMinutes)
    })

    it('ใบที่หยุดนับหลายใบเรียงตามเลข', async () => {
      const a = await add('หยุดนับ A')
      await db.update(tickets).set({ status: 'waiting_customer' }).where(eq(tickets.code, a.code))

      const result = await codes('?status=waiting_customer')
      expect(result).toEqual(['ND-2027', a.code])
    })

    it('ใบที่ปิดแล้วเรียงเลขใหม่ไปเก่า', async () => {
      const a = await add('ปิดแล้ว A')
      await db.update(tickets).set({ status: 'resolved' }).where(eq(tickets.code, a.code))

      expect(await codes('?status=resolved')).toEqual([a.code, 'ND-2001'])
    })
  })
})
