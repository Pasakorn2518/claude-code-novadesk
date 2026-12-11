import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../app'
import type { Db } from '../../db/client'
import { dispatches, engineers, ticketEvents, tickets, type NewTicket } from '../../db/schema'
import { createTestDb, seedBasic, TEST_NOW } from '../../db/test-utils'

// ข้อมูลสมมติทั้งหมด พิกัดและสถานะของช่างมาจาก seedBasic ตามตัวอย่างในหัวข้อ 10 ของสเปก
// - ND-2042 (Premium, หน้างาน opd)  ตั้งเวลารับแจ้งให้เหลือ 30 นาทีก่อนครบขั้น "ถึงหน้างาน"
// - ND-3002 (Premium, หน้างาน admin) ตัวอย่าง 2: วิชัยเดินทางไป opd ของลูกค้ารายเดียวกัน
// - ND-2040 (Standard, ชลบุรี), ND-3003 (Basic), ND-3004 (P4 ต้องไปหน้างาน)

type Suggestion = {
  engineerId: string
  name: string
  initials: string
  team: string
  status: string
  etaMinutes: number
  distanceKm: number
  origin: 'engineer' | 'site'
  sameCustomer: boolean
  fitsSla: boolean
  lateByMinutes: number
}

type SuggestionsBody = {
  ticket: { code: string; onsiteRemainingMinutes: number | null }
  items: Suggestion[]
}

type DispatchBody = {
  id: number
  ticketCode: string
  engineerId: string
  status: string
  etaMinutes: number
  createdAt?: string
  updatedAt?: string
}

type ErrorBody = { error: { code: string; message: string } }

const iso = (date: Date) => date.toISOString()
const minutesFrom = (base: Date, minutes: number) => new Date(base.getTime() + minutes * 60_000)
const THAI = /[฀-๿]/

const json = async <T>(res: Response) => (await res.json()) as T

const expectError = async (res: Response, status: number, code: string) => {
  expect(res.status).toBe(status)
  const body = await json<ErrorBody>(res)
  expect(Object.keys(body)).toEqual(['error'])
  expect(Object.keys(body.error).sort()).toEqual(['code', 'message'])
  expect(body.error.code).toBe(code)
  expect(body.error.message.trim().length).toBeGreaterThan(0)
  expect(body.error.message).toMatch(THAI)
  return body
}

const expectValidationError = async (res: Response) => {
  expect(res.status).toBe(400)
  const body = await json<ErrorBody>(res)
  expect(['VALIDATION_ERROR', 'INVALID_JSON']).toContain(body.error.code)
  expect(body.error.message).toMatch(THAI)
}

/** กติกาข้อ 6: sameCustomer && fitsSla ก่อน แล้ว ETA น้อยไปมาก เท่ากันเรียงตาม engineerId */
const expectRanked = (items: Suggestion[]) => {
  const group = (i: Suggestion) => (i.sameCustomer && i.fitsSla ? 0 : 1)
  const expected = [...items].sort(
    (a, b) =>
      group(a) - group(b) ||
      a.etaMinutes - b.etaMinutes ||
      (a.engineerId < b.engineerId ? -1 : a.engineerId > b.engineerId ? 1 : 0)
  )
  expect(items.map((i) => i.engineerId)).toEqual(expected.map((i) => i.engineerId))
}

describe('Dispatch API', () => {
  let db: Db
  let app: ReturnType<typeof createApp>
  let clock: Date

  const setClock = (date: Date) => {
    clock = date
    vi.setSystemTime(date)
  }

  const insertTicket = async (overrides: Partial<NewTicket> & Pick<NewTicket, 'code'>) => {
    await db.insert(tickets).values({
      customerId: 'cus-vejthara',
      contractId: 'ma-2569-014',
      siteId: 'site-vejthara-admin',
      title: 'ทดสอบส่งช่าง',
      priority: 2,
      status: 'acknowledged',
      requiresOnsite: true,
      reportedAt: iso(minutesFrom(TEST_NOW, -90)),
      acknowledgedAt: iso(minutesFrom(TEST_NOW, -83)),
      ...overrides
    })
  }

  /** ตั้งเวลารับแจ้งของ Ticket ให้ผ่านมาแล้วกี่นาที ณ TEST_NOW */
  const reportedAgo = async (code: string, minutes: number) => {
    await db
      .update(tickets)
      .set({ reportedAt: iso(minutesFrom(TEST_NOW, -minutes)) })
      .where(eq(tickets.code, code))
  }

  const ticketRow = async (code: string) => {
    const [row] = await db.select().from(tickets).where(eq(tickets.code, code))
    if (!row) throw new Error(`ไม่พบ Ticket ${code} ในข้อมูลทดสอบ`)
    return row
  }

  const dispatchRows = async (code: string) => {
    const ticket = await ticketRow(code)
    return db.select().from(dispatches).where(eq(dispatches.ticketId, ticket.id))
  }

  const eventsOf = async (code: string) => {
    const ticket = await ticketRow(code)
    return db.select().from(ticketEvents).where(eq(ticketEvents.ticketId, ticket.id))
  }

  const getSuggestions = (code: string) => app.request(`/api/tickets/${code}/engineer-suggestions`)

  const suggestions = async (code: string) => {
    const res = await getSuggestions(code)
    expect(res.status).toBe(200)
    return json<SuggestionsBody>(res)
  }

  const find = (body: SuggestionsBody, engineerId: string) => {
    const found = body.items.find((i) => i.engineerId === engineerId)
    if (!found) throw new Error(`ไม่พบ ${engineerId} ในรายการแนะนำ`)
    return found
  }

  const postDispatch = (code: string, body: unknown) =>
    app.request(`/api/tickets/${code}/dispatches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    })

  const patchDispatch = (id: number | string, body: unknown) =>
    app.request(`/api/dispatches/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    })

  const createDispatch = async (code = 'ND-2042', engineerId = 'eng-sukanya') => {
    const res = await postDispatch(code, { engineerId })
    expect(res.status).toBe(201)
    return json<DispatchBody>(res)
  }

  const STEPS = ['en_route', 'onsite', 'done'] as const

  /** เดินสถานะของ dispatch ไปจนถึงสถานะที่ต้องการ (ผ่านทุกขั้นตามลำดับ) */
  const advanceTo = async (id: number, target: (typeof STEPS)[number]) => {
    for (const step of STEPS) {
      const res = await patchDispatch(id, { status: step })
      expect(res.status).toBe(200)
      if (step === target) return
    }
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    clock = TEST_NOW
    vi.setSystemTime(TEST_NOW)

    db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => clock })

    // Premium เหลือ 30 นาทีก่อนครบขั้น "ถึงหน้างาน" (เป้าหมาย 2 ชม. รับแจ้งมาแล้ว 90 นาที)
    await reportedAgo('ND-2042', 90)
    await insertTicket({ code: 'ND-3002' })
    // Standard: เป้าหมาย 4 ชม. รับแจ้งมาแล้ว 90 นาที เหลือ 150 นาที
    await reportedAgo('ND-2040', 90)
    // Basic: เป้าหมาย 1 วัน รับแจ้งมาแล้ว 60 นาที เหลือ 1380 นาที
    await insertTicket({
      code: 'ND-3003',
      customerId: 'cus-weerawat-law',
      contractId: 'ma-2569-027',
      siteId: 'site-weerawat-sathorn',
      priority: 3,
      reportedAt: iso(minutesFrom(TEST_NOW, -60))
    })
    // P4 ที่ต้องไปหน้างาน (ไม่มีขั้นถึงหน้างาน)
    await insertTicket({
      code: 'ND-3004',
      customerId: 'cus-napalai-logis',
      contractId: 'ma-2569-003',
      siteId: 'site-napalai-bangna',
      priority: 4
    })
    // ต้องไปหน้างานแต่ไม่ได้ระบุหน้างาน
    await insertTicket({ code: 'ND-3005', siteId: null })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('GET /api/tickets/:code/engineer-suggestions (AC-1)', () => {
    it('ไม่แสดงช่างที่ไม่ได้เข้างาน (off)', async () => {
      const body = await suggestions('ND-2042')

      const ids = body.items.map((i) => i.engineerId)
      expect(ids).not.toContain('eng-kittipong')
      expect(ids).not.toContain('eng-narong')
      expect(body.items).toHaveLength(8)
      expect(body.items.every((i) => i.status !== 'off')).toBe(true)
    })

    it('ช่างที่เปลี่ยนเป็น off ถูกตัดออกจากรายการ และช่างที่กลับมาทำงานปรากฏในรายการ', async () => {
      await db.update(engineers).set({ status: 'off' }).where(eq(engineers.id, 'eng-sukanya'))
      await db.update(engineers).set({ status: 'available' }).where(eq(engineers.id, 'eng-narong'))

      const ids = (await suggestions('ND-2042')).items.map((i) => i.engineerId)

      expect(ids).not.toContain('eng-sukanya')
      expect(ids).toContain('eng-narong')
    })

    it('ตอบข้อมูลครบตามสัญญา: ticket.code, onsiteRemainingMinutes และรายละเอียดช่าง', async () => {
      const body = await suggestions('ND-2042')

      expect(body.ticket).toEqual({ code: 'ND-2042', onsiteRemainingMinutes: 30 })
      expect(find(body, 'eng-sukanya')).toMatchObject({
        engineerId: 'eng-sukanya',
        name: 'สุกัญญา กล้าหาญ',
        initials: 'สก',
        team: 'network',
        status: 'available',
        origin: 'engineer'
      })
    })

    it('เรียงตามกติกาข้อ 6 (กลุ่มก่อน แล้ว ETA น้อยไปมาก เท่ากันตาม engineerId)', async () => {
      const body = await suggestions('ND-2042')

      expectRanked(body.items)
    })

    it('เมื่อไม่มีช่างลูกค้ารายเดียวกันที่ทัน SLA เรียง ETA น้อยไปมากล้วน ๆ', async () => {
      const body = await suggestions('ND-2040')

      const etas = body.items.map((i) => i.etaMinutes)
      expect(etas).toEqual([...etas].sort((a, b) => a - b))
    })

    it('ETA เท่ากันเรียงตาม engineerId (ช่างที่อยู่สำนักงานและว่างเหมือนกัน)', async () => {
      await db
        .update(engineers)
        .set({ status: 'available', lat: 13.7466, lng: 100.5393 })
        .where(eq(engineers.id, 'eng-somchai'))

      const body = await suggestions('ND-2042')

      const pimchanok = body.items.findIndex((i) => i.engineerId === 'eng-pimchanok')
      const somchai = body.items.findIndex((i) => i.engineerId === 'eng-somchai')
      expect(find(body, 'eng-pimchanok').etaMinutes).toBe(find(body, 'eng-somchai').etaMinutes)
      expect(pimchanok).toBeLessThan(somchai)
    })

    it('ตอบ 404 NOT_FOUND ภาษาไทยเมื่อไม่พบ Ticket', async () => {
      const res = await getSuggestions('ND-9999')

      const body = await expectError(res, 404, 'NOT_FOUND')
      expect(body.error.message).toContain('ND-9999')
    })

    it('ตอบ 400 VALIDATION_ERROR เมื่อเลข Ticket รูปแบบไม่ถูกต้อง', async () => {
      const res = await getSuggestions('abc')

      await expectError(res, 400, 'VALIDATION_ERROR')
    })

    it('ตอบ 422 ONSITE_NOT_REQUIRED เมื่อ Ticket ไม่ต้องไปหน้างาน', async () => {
      const res = await getSuggestions('ND-2044')

      const body = await expectError(res, 422, 'ONSITE_NOT_REQUIRED')
      expect(body.error.message).toContain('ND-2044')
    })

    it('ตอบ 422 SITE_REQUIRED เมื่อ Ticket ไม่ได้ระบุหน้างาน', async () => {
      const res = await getSuggestions('ND-3005')

      await expectError(res, 422, 'SITE_REQUIRED')
    })

    it('Ticket ที่ไม่ต้องไปหน้างานและไม่มีหน้างาน ตอบ ONSITE_NOT_REQUIRED ก่อน SITE_REQUIRED', async () => {
      await insertTicket({ code: 'ND-3006', siteId: null, requiresOnsite: false })

      const res = await getSuggestions('ND-3006')

      await expectError(res, 422, 'ONSITE_NOT_REQUIRED')
    })

    it('ไม่เปลี่ยนข้อมูลใด ๆ ในฐานข้อมูล (อ่านอย่างเดียว)', async () => {
      await suggestions('ND-2042')

      expect(await dispatchRows('ND-2042')).toHaveLength(0)
      expect((await ticketRow('ND-2042')).engineerId).toBeNull()
    })
  })

  describe('ETA ของช่างแต่ละคน (AC-2)', () => {
    it('ตัวอย่าง 1: สุกัญญา (ว่าง) ไปอาคารผู้ป่วยนอก ระยะ 4.84 กม. ETA 20 นาที', async () => {
      const item = find(await suggestions('ND-2042'), 'eng-sukanya')

      expect(item.etaMinutes).toBe(20)
      expect(item.distanceKm).toBeCloseTo(4.84, 2)
    })

    it('distanceKm ในผลลัพธ์ปัดเป็นทศนิยม 2 ตำแหน่ง', async () => {
      const body = await suggestions('ND-2042')

      for (const item of body.items) {
        expect(Math.round(item.distanceKm * 100) / 100).toBe(item.distanceKm)
      }
    })

    it('ช่างสถานะ busy ได้เวลาเตรียมตัว 40 นาที (ปิยะนุช จากสำนักงานไปอาคารอำนวยการ 5 + 40 = 45)', async () => {
      const item = find(await suggestions('ND-3002'), 'eng-piyanuch')

      expect(item.status).toBe('busy')
      expect(item.etaMinutes).toBe(45)
    })

    it('ช่างที่ว่างจากสำนักงาน (พิมพ์ชนก) ได้ 5 + 10 = 15 นาที ไปอาคารอำนวยการ', async () => {
      const item = find(await suggestions('ND-3002'), 'eng-pimchanok')

      expect(item.etaMinutes).toBe(15)
    })

    it('ช่างสถานะ en_route ของลูกค้ารายอื่น (มาลี) ใช้ตำแหน่งตัวเองและเตรียมตัว 40 นาที', async () => {
      const item = find(await suggestions('ND-2042'), 'eng-malee')

      expect(item.origin).toBe('engineer')
      expect(item.etaMinutes).toBe(Math.ceil((item.distanceKm / 30) * 60) + 40)
    })

    it('ช่างสถานะ onsite ของลูกค้ารายอื่น (ธนกร) ใช้ตำแหน่งตัวเองและเตรียมตัว 40 นาที', async () => {
      const item = find(await suggestions('ND-2042'), 'eng-thanakorn')

      expect(item.status).toBe('onsite')
      expect(item.origin).toBe('engineer')
      expect(item.sameCustomer).toBe(false)
      expect(item.etaMinutes).toBeGreaterThan(40)
    })
  })

  describe('ช่างของลูกค้ารายเดียวกัน (AC-3)', () => {
    it('ตัวอย่าง 2: วิชัยจากอาคารผู้ป่วยนอกไปอาคารอำนวยการ ETA 41 นาที sameCustomer และ origin เป็น site', async () => {
      const item = find(await suggestions('ND-3002'), 'eng-wichai')

      expect(item).toMatchObject({
        status: 'en_route',
        etaMinutes: 41,
        origin: 'site',
        sameCustomer: true
      })
      expect(item.distanceKm).toBeCloseTo(0.12, 2)
    })

    it('ตัวอย่าง 2: ไม่ทัน SLA จึงไม่ถูกเลื่อนขึ้น สุกัญญา (20) มาก่อนวิชัย (41)', async () => {
      const body = await suggestions('ND-3002')

      const ids = body.items.map((i) => i.engineerId)
      expect(find(body, 'eng-wichai').fitsSla).toBe(false)
      expect(ids.indexOf('eng-sukanya')).toBeLessThan(ids.indexOf('eng-wichai'))
      expect(ids[0]).not.toBe('eng-wichai')
      expectRanked(body.items)
    })

    it('ช่างลูกค้ารายเดียวกันที่ทัน SLA ถูกเรียงขึ้นก่อน แม้ ETA มากกว่าช่างคนอื่น', async () => {
      await reportedAgo('ND-3002', 60) // เหลือ 60 นาที วิชัย 41 ทัน

      const body = await suggestions('ND-3002')

      expect(body.items[0]).toMatchObject({
        engineerId: 'eng-wichai',
        sameCustomer: true,
        fitsSla: true
      })
      expect(body.items[0]!.etaMinutes).toBeGreaterThan(body.items[1]!.etaMinutes)
      expectRanked(body.items)
    })

    it('ช่างลูกค้าคนละรายได้ sameCustomer เป็น false และ origin เป็น engineer', async () => {
      const body = await suggestions('ND-3002')

      for (const id of ['eng-sukanya', 'eng-malee', 'eng-thanakorn', 'eng-pimchanok']) {
        expect(find(body, id)).toMatchObject({ sameCustomer: false, origin: 'engineer' })
      }
    })

    it('ช่างสถานะ onsite ที่หน้างานของลูกค้ารายเดียวกัน ใช้ตำแหน่งหน้างาน (ระยะ 0 + เตรียมตัว 40)', async () => {
      await db
        .update(engineers)
        .set({ status: 'onsite', currentSiteId: 'site-vejthara-admin' })
        .where(eq(engineers.id, 'eng-pimchanok'))

      const item = find(await suggestions('ND-3002'), 'eng-pimchanok')

      expect(item).toMatchObject({
        sameCustomer: true,
        origin: 'site',
        distanceKm: 0,
        etaMinutes: 40
      })
    })

    it('ช่างสถานะ busy ที่มี current_site_id เป็นลูกค้ารายเดียวกัน ไม่ถือเป็น sameCustomer (ใช้ตำแหน่งช่างเอง)', async () => {
      await db
        .update(engineers)
        .set({ currentSiteId: 'site-vejthara-opd' })
        .where(eq(engineers.id, 'eng-piyanuch'))

      const item = find(await suggestions('ND-3002'), 'eng-piyanuch')

      expect(item).toMatchObject({ sameCustomer: false, origin: 'engineer', etaMinutes: 45 })
    })

    it('ช่างสถานะ available ที่มี current_site_id เป็นลูกค้ารายเดียวกัน ไม่ถือเป็น sameCustomer', async () => {
      await db
        .update(engineers)
        .set({ currentSiteId: 'site-vejthara-opd' })
        .where(eq(engineers.id, 'eng-sukanya'))

      const item = find(await suggestions('ND-3002'), 'eng-sukanya')

      expect(item).toMatchObject({ sameCustomer: false, origin: 'engineer', etaMinutes: 20 })
    })

    it('ช่างที่กำลังเดินทางไปหน้างานของลูกค้ารายอื่น (มาลี) ไม่ใช่ sameCustomer', async () => {
      const item = find(await suggestions('ND-3002'), 'eng-malee')

      expect(item.sameCustomer).toBe(false)
    })

    it('ช่างที่ off ไม่ถูกเลื่อนขึ้นแม้ current_site_id เป็นลูกค้ารายเดียวกัน', async () => {
      await db
        .update(engineers)
        .set({ status: 'off', currentSiteId: 'site-vejthara-opd' })
        .where(eq(engineers.id, 'eng-narong'))

      const ids = (await suggestions('ND-3002')).items.map((i) => i.engineerId)

      expect(ids).not.toContain('eng-narong')
    })
  })

  describe('ทัน SLA หรือไม่ (AC-4)', () => {
    it('Premium: ตัวอย่าง 1 ETA 20 เหลือ 30 ทัน SLA lateByMinutes 0', async () => {
      const body = await suggestions('ND-2042')

      expect(body.ticket.onsiteRemainingMinutes).toBe(30)
      expect(find(body, 'eng-sukanya')).toMatchObject({
        etaMinutes: 20,
        fitsSla: true,
        lateByMinutes: 0
      })
    })

    it('Premium: ตัวอย่าง 2 ETA 41 เหลือ 30 ไม่ทัน สาย 11 นาที', async () => {
      const body = await suggestions('ND-3002')

      expect(find(body, 'eng-wichai')).toMatchObject({
        etaMinutes: 41,
        fitsSla: false,
        lateByMinutes: 11
      })
    })

    it('ETA เท่ากับเวลาที่เหลือพอดี = ทัน SLA (ปรับเวลารับแจ้งให้เหลือ 20 นาที)', async () => {
      await reportedAgo('ND-2042', 100)

      const body = await suggestions('ND-2042')

      expect(body.ticket.onsiteRemainingMinutes).toBe(20)
      expect(find(body, 'eng-sukanya')).toMatchObject({
        etaMinutes: 20,
        fitsSla: true,
        lateByMinutes: 0
      })
    })

    it('ETA เกินเวลาที่เหลือ 1 นาที = ไม่ทัน สาย 1 นาที (เหลือ 19 นาที)', async () => {
      await reportedAgo('ND-2042', 101)

      const body = await suggestions('ND-2042')

      expect(body.ticket.onsiteRemainingMinutes).toBe(19)
      expect(find(body, 'eng-sukanya')).toMatchObject({ fitsSla: false, lateByMinutes: 1 })
    })

    it('Standard: เป้าหมาย 4 ชม. (เหลือ 150 นาที) ช่างที่ไม่ทันบอกจำนวนนาทีที่สาย', async () => {
      const body = await suggestions('ND-2040')

      expect(body.ticket.onsiteRemainingMinutes).toBe(150)
      expect(find(body, 'eng-sukanya')).toMatchObject({ fitsSla: true, lateByMinutes: 0 })
      const thanakorn = find(body, 'eng-thanakorn')
      expect(thanakorn.fitsSla).toBe(false)
      expect(thanakorn.lateByMinutes).toBe(thanakorn.etaMinutes - 150)
      for (const item of body.items) {
        expect(item.fitsSla).toBe(item.etaMinutes <= 150)
        expect(item.lateByMinutes).toBe(Math.max(0, item.etaMinutes - 150))
      }
    })

    it('Basic: เป้าหมาย 1 วัน (เหลือ 1380 นาที) ช่างทุกคนทัน', async () => {
      const body = await suggestions('ND-3003')

      expect(body.ticket.onsiteRemainingMinutes).toBe(1380)
      expect(body.items.every((i) => i.fitsSla && i.lateByMinutes === 0)).toBe(true)
    })

    it('Basic: เกินกำหนดแล้ว (ติดลบ) ช่างทุกคนไม่ทัน และ lateBy นับรวมเวลาที่เกินมาแล้ว', async () => {
      await reportedAgo('ND-3003', 1500) // เป้าหมาย 1440 นาที เกินมา 60 นาที

      const body = await suggestions('ND-3003')

      expect(body.ticket.onsiteRemainingMinutes).toBe(-60)
      expect(body.items.every((i) => !i.fitsSla)).toBe(true)
      for (const item of body.items) expect(item.lateByMinutes).toBe(item.etaMinutes + 60)
    })

    it('Premium: เกินกำหนดแล้ว ช่างลูกค้ารายเดียวกันไม่ถูกเลื่อนขึ้น', async () => {
      await reportedAgo('ND-3002', 130) // เหลือ -10

      const body = await suggestions('ND-3002')

      expect(body.ticket.onsiteRemainingMinutes).toBe(-10)
      expect(body.items.every((i) => !i.fitsSla)).toBe(true)
      expect(find(body, 'eng-wichai').lateByMinutes).toBe(41 + 10)
      expect(body.items[0]!.engineerId).not.toBe('eng-wichai')
      expectRanked(body.items)
    })

    it('P4 ที่ต้องไปหน้างาน: onsiteRemainingMinutes เป็น null และทุกคนทัน SLA', async () => {
      const body = await suggestions('ND-3004')

      expect(body.ticket.onsiteRemainingMinutes).toBeNull()
      expect(body.items.length).toBeGreaterThan(0)
      expect(body.items.every((i) => i.fitsSla && i.lateByMinutes === 0)).toBe(true)
    })

    it('Ticket สถานะ waiting_customer ยังคำนวณจากเวลาที่เหลือ ณ ตอนนี้ (ไม่หักช่วงหยุดนับ)', async () => {
      await db
        .update(tickets)
        .set({ status: 'waiting_customer', pausedReason: 'รอลูกค้าเปิดห้อง Server' })
        .where(eq(tickets.code, 'ND-2042'))

      const body = await suggestions('ND-2042')

      expect(body.ticket.onsiteRemainingMinutes).toBe(30)
      expect(find(body, 'eng-sukanya').fitsSla).toBe(true)
    })

    it('คำนวณเวลาที่เหลือจาก now() ที่ฉีดเข้ามา เมื่อเวลาผ่านไป 10 นาทีเวลาที่เหลือลดลง 10 นาที', async () => {
      setClock(minutesFrom(TEST_NOW, 10))

      const body = await suggestions('ND-2042')

      expect(body.ticket.onsiteRemainingMinutes).toBe(20)
    })

    it('ขั้นถึงหน้างานคำนวณได้แม้ Ticket ยังไม่ตอบรับ (ไม่ถูกขั้นตอบรับทับ)', async () => {
      await db
        .update(tickets)
        .set({ acknowledgedAt: null, status: 'new' })
        .where(eq(tickets.code, 'ND-2042'))

      const body = await suggestions('ND-2042')

      expect(body.ticket.onsiteRemainingMinutes).toBe(30)
    })

    it('Ticket ที่ถึงหน้างานแล้ว (onsite_at มีค่า) ยังคำนวณขั้นถึงหน้างานได้', async () => {
      await db
        .update(tickets)
        .set({ onsiteAt: iso(minutesFrom(TEST_NOW, -5)) })
        .where(eq(tickets.code, 'ND-2042'))

      const body = await suggestions('ND-2042')

      expect(body.ticket.onsiteRemainingMinutes).toBe(30)
    })
  })

  describe('POST /api/tickets/:code/dispatches (AC-5)', () => {
    it('ส่งช่างสำเร็จ 201 พร้อมข้อมูลตามสัญญา', async () => {
      const res = await postDispatch('ND-2042', { engineerId: 'eng-sukanya' })

      expect(res.status).toBe(201)
      const body = await json<DispatchBody>(res)
      expect(body).toEqual({
        id: expect.any(Number),
        ticketCode: 'ND-2042',
        engineerId: 'eng-sukanya',
        status: 'assigned',
        etaMinutes: 20,
        createdAt: iso(TEST_NOW)
      })
    })

    it('บันทึกแถวใน dispatches สถานะ assigned พร้อม ETA และเวลา ณ ตอนส่ง', async () => {
      const created = await createDispatch()

      const rows = await dispatchRows('ND-2042')
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({
        id: created.id,
        engineerId: 'eng-sukanya',
        status: 'assigned',
        etaMinutes: 20,
        createdAt: iso(TEST_NOW),
        updatedAt: iso(TEST_NOW)
      })
    })

    it('คำนวณ ETA ตอนส่งด้วยกติกา AC-3 (วิชัยไปอาคารอำนวยการ ได้ 41 นาที)', async () => {
      const created = await createDispatch('ND-3002', 'eng-wichai')

      expect(created.etaMinutes).toBe(41)
    })

    it('ตั้ง tickets.engineer_id เป็นช่างที่เลือก', async () => {
      await createDispatch()

      expect((await ticketRow('ND-2042')).engineerId).toBe('eng-sukanya')
    })

    it('เพิ่มเหตุการณ์ระบบ "ส่ง{ชื่อช่าง}ไปหน้างาน" ใน ticket_events', async () => {
      const before = (await eventsOf('ND-2042')).length

      await createDispatch()

      const events = await eventsOf('ND-2042')
      expect(events).toHaveLength(before + 1)
      const last = events[events.length - 1]!
      expect(last.kind).toBe('system')
      expect(last.author).toBe('ระบบ')
      expect(last.body).toMatch(/^ส่งสุกัญญา( กล้าหาญ)?ไปหน้างาน$/)
    })

    it('Ticket เดิมที่มี engineer_id อยู่แล้วแต่ไม่มีแถว dispatches ส่งช่างใหม่ได้ (ไม่ Backfill)', async () => {
      expect((await ticketRow('ND-2038')).engineerId).toBe('eng-wichai')

      const res = await postDispatch('ND-2038', { engineerId: 'eng-sukanya' })

      expect(res.status).toBe(201)
      expect((await ticketRow('ND-2038')).engineerId).toBe('eng-sukanya')
    })

    it('ตอบ 404 NOT_FOUND เมื่อไม่พบ Ticket และไม่สร้างข้อมูล', async () => {
      const res = await postDispatch('ND-9999', { engineerId: 'eng-sukanya' })

      const body = await expectError(res, 404, 'NOT_FOUND')
      expect(body.error.message).toContain('ND-9999')
      expect(await db.select().from(dispatches)).toHaveLength(0)
    })

    it('ตอบ 404 NOT_FOUND เมื่อไม่พบช่าง และไม่สร้างข้อมูล', async () => {
      const res = await postDispatch('ND-2042', { engineerId: 'eng-unknown' })

      await expectError(res, 404, 'NOT_FOUND')
      expect(await dispatchRows('ND-2042')).toHaveLength(0)
      expect((await ticketRow('ND-2042')).engineerId).toBeNull()
    })

    it('ตอบ 400 เมื่อเลข Ticket รูปแบบไม่ถูกต้อง', async () => {
      const res = await postDispatch('abc', { engineerId: 'eng-sukanya' })

      await expectError(res, 400, 'VALIDATION_ERROR')
    })

    it.each([
      ['ไม่ส่ง engineerId', {}],
      ['engineerId เป็นตัวเลข', { engineerId: 123 }],
      ['engineerId เป็นข้อความว่าง', { engineerId: '' }],
      ['engineerId เป็น null', { engineerId: null }],
      ['Body เป็น JSON String', '"ข้อความ"'],
      ['Body เป็นอาร์เรย์', []]
    ])('ตอบ 400 เมื่อ Body ผิด: %s', async (_name, body) => {
      const res = await postDispatch('ND-2042', body)

      await expectValidationError(res)
      expect(await dispatchRows('ND-2042')).toHaveLength(0)
    })

    it('ตอบ 400 เมื่อ Body ไม่ใช่ JSON ที่ถูกต้อง', async () => {
      const res = await postDispatch('ND-2042', '{ engineerId: ')

      await expectValidationError(res)
    })

    it('ตอบ 422 ONSITE_NOT_REQUIRED เมื่อ Ticket ไม่ต้องไปหน้างาน และไม่สร้างข้อมูล', async () => {
      const before = (await eventsOf('ND-2044')).length

      const res = await postDispatch('ND-2044', { engineerId: 'eng-sukanya' })

      const body = await expectError(res, 422, 'ONSITE_NOT_REQUIRED')
      expect(body.error.message).toContain('ND-2044')
      expect(await dispatchRows('ND-2044')).toHaveLength(0)
      expect((await eventsOf('ND-2044')).length).toBe(before)
    })

    it('ตอบ 422 ENGINEER_OFF เมื่อช่างไม่ได้เข้างาน และไม่สร้างข้อมูล', async () => {
      const before = (await eventsOf('ND-2042')).length

      const res = await postDispatch('ND-2042', { engineerId: 'eng-kittipong' })

      const body = await expectError(res, 422, 'ENGINEER_OFF')
      expect(body.error.message).toContain('กิตติพงษ์')
      expect(await dispatchRows('ND-2042')).toHaveLength(0)
      expect((await ticketRow('ND-2042')).engineerId).toBeNull()
      expect((await eventsOf('ND-2042')).length).toBe(before)
    })

    it('Ticket ไม่ต้องไปหน้างานและช่างเป็น off ตอบ ONSITE_NOT_REQUIRED ก่อน (ตามลำดับขั้นตอน)', async () => {
      const res = await postDispatch('ND-2044', { engineerId: 'eng-kittipong' })

      await expectError(res, 422, 'ONSITE_NOT_REQUIRED')
    })

    it('ไม่พบช่างตอบ 404 ก่อน แม้ Ticket ไม่ต้องไปหน้างาน', async () => {
      const res = await postDispatch('ND-2044', { engineerId: 'eng-unknown' })

      await expectError(res, 404, 'NOT_FOUND')
    })

    it('ตอบ 409 DISPATCH_ALREADY_ACTIVE เมื่อส่งช่างซ้ำขณะที่ยังไม่จบ และไม่เปลี่ยนช่างเดิม', async () => {
      await createDispatch('ND-2042', 'eng-sukanya')
      const events = (await eventsOf('ND-2042')).length

      const res = await postDispatch('ND-2042', { engineerId: 'eng-pimchanok' })

      const body = await expectError(res, 409, 'DISPATCH_ALREADY_ACTIVE')
      expect(body.error.message).toContain('ND-2042')
      expect(await dispatchRows('ND-2042')).toHaveLength(1)
      expect((await ticketRow('ND-2042')).engineerId).toBe('eng-sukanya')
      expect((await eventsOf('ND-2042')).length).toBe(events)
    })

    it('ส่งช่างคนเดิมซ้ำก็ตอบ 409 DISPATCH_ALREADY_ACTIVE', async () => {
      await createDispatch('ND-2042', 'eng-sukanya')

      const res = await postDispatch('ND-2042', { engineerId: 'eng-sukanya' })

      await expectError(res, 409, 'DISPATCH_ALREADY_ACTIVE')
    })

    it.each(['en_route', 'onsite'] as const)(
      'ยังตอบ 409 เมื่อการส่งเดิมอยู่สถานะ %s (ยังไม่จบ)',
      async (status) => {
        const created = await createDispatch()
        await advanceTo(created.id, status)

        const res = await postDispatch('ND-2042', { engineerId: 'eng-pimchanok' })

        await expectError(res, 409, 'DISPATCH_ALREADY_ACTIVE')
      }
    )

    it('การส่งที่ยังไม่จบของ Ticket หนึ่งไม่กระทบการส่งช่างให้ Ticket อื่น', async () => {
      await createDispatch('ND-2042', 'eng-sukanya')

      const res = await postDispatch('ND-3002', { engineerId: 'eng-pimchanok' })

      expect(res.status).toBe(201)
    })

    it('ส่งช่างใหม่ได้หลังการส่งเดิมจบ (done) และ engineer_id เปลี่ยนเป็นช่างคนใหม่', async () => {
      const first = await createDispatch('ND-2042', 'eng-sukanya')
      await advanceTo(first.id, 'done')

      const res = await postDispatch('ND-2042', { engineerId: 'eng-pimchanok' })

      expect(res.status).toBe(201)
      const second = await json<DispatchBody>(res)
      expect(second.id).not.toBe(first.id)
      expect(second.status).toBe('assigned')
      expect((await ticketRow('ND-2042')).engineerId).toBe('eng-pimchanok')
      expect(await dispatchRows('ND-2042')).toHaveLength(2)
    })

    it('ส่งช่างคนเดิมซ้ำได้หลังการส่งเดิมจบ (done)', async () => {
      const first = await createDispatch('ND-2042', 'eng-sukanya')
      await advanceTo(first.id, 'done')

      const res = await postDispatch('ND-2042', { engineerId: 'eng-sukanya' })

      expect(res.status).toBe(201)
    })
  })

  describe('PATCH /api/dispatches/:id (AC-6)', () => {
    it('เปลี่ยนสถานะผ่านครบ 3 ขั้น assigned → en_route → onsite → done ตอบ 200 ตามสัญญา', async () => {
      const created = await createDispatch()

      for (const [index, status] of STEPS.entries()) {
        const at = minutesFrom(TEST_NOW, (index + 1) * 10)
        setClock(at)

        const res = await patchDispatch(created.id, { status })

        expect(res.status).toBe(200)
        expect(await json<DispatchBody>(res)).toEqual({
          id: created.id,
          ticketCode: 'ND-2042',
          engineerId: 'eng-sukanya',
          status,
          etaMinutes: 20,
          updatedAt: iso(at)
        })
        const [row] = await dispatchRows('ND-2042')
        expect(row).toMatchObject({ status, updatedAt: iso(at), createdAt: iso(TEST_NOW) })
      }
    })

    it('ตัวอย่างในสเปก: onsite ตอบ updatedAt 07:25 เมื่อเวลาเป็น 07:25', async () => {
      const created = await createDispatch()
      await patchDispatch(created.id, { status: 'en_route' })
      setClock(new Date('2026-12-03T07:25:00.000Z'))

      const res = await patchDispatch(created.id, { status: 'onsite' })

      const body = await json<DispatchBody>(res)
      expect(body.updatedAt).toBe('2026-12-03T07:25:00.000Z')
    })

    it('onsite ตั้ง tickets.onsite_at เป็นเวลา now()', async () => {
      const created = await createDispatch()
      await patchDispatch(created.id, { status: 'en_route' })
      expect((await ticketRow('ND-2042')).onsiteAt).toBeNull()
      const at = minutesFrom(TEST_NOW, 25)
      setClock(at)

      await patchDispatch(created.id, { status: 'onsite' })

      expect((await ticketRow('ND-2042')).onsiteAt).toBe(iso(at))
    })

    it('en_route ไม่ตั้ง onsite_at และ done ไม่เปลี่ยน onsite_at ที่ตั้งไว้แล้ว', async () => {
      const created = await createDispatch()
      await patchDispatch(created.id, { status: 'en_route' })
      expect((await ticketRow('ND-2042')).onsiteAt).toBeNull()
      const at = minutesFrom(TEST_NOW, 25)
      setClock(at)
      await patchDispatch(created.id, { status: 'onsite' })
      setClock(minutesFrom(TEST_NOW, 90))

      await patchDispatch(created.id, { status: 'done' })

      expect((await ticketRow('ND-2042')).onsiteAt).toBe(iso(at))
    })

    it.each([
      ['en_route', /^สุกัญญา( กล้าหาญ)?กำลังเดินทางไปหน้างาน$/],
      ['onsite', /^สุกัญญา( กล้าหาญ)?ถึงหน้างานแล้ว$/],
      ['done', /^สุกัญญา( กล้าหาญ)?ทำงานที่หน้างานเสร็จแล้ว$/]
    ] as const)('สถานะ %s เพิ่มเหตุการณ์ระบบหนึ่งรายการตามตารางหัวข้อ 7', async (status, pattern) => {
      const created = await createDispatch()
      await advanceTo(created.id, status)
      const events = await eventsOf('ND-2042')

      const matching = events.filter((e) => pattern.test(e.body))
      expect(matching).toHaveLength(1)
      expect(matching[0]).toMatchObject({ kind: 'system', author: 'ระบบ' })
    })

    it('ทุกขั้นเพิ่มเหตุการณ์ทีละ 1 รายการ รวม 3 รายการเมื่อผ่านครบ', async () => {
      const created = await createDispatch()
      const base = (await eventsOf('ND-2042')).length

      for (const [index, status] of STEPS.entries()) {
        await patchDispatch(created.id, { status })
        expect((await eventsOf('ND-2042')).length).toBe(base + index + 1)
      }
    })

    it('ข้ามขั้นจาก assigned ไป onsite ตอบ 409 INVALID_TRANSITION โดยไม่เปลี่ยนข้อมูล', async () => {
      const created = await createDispatch()
      const events = (await eventsOf('ND-2042')).length

      const res = await patchDispatch(created.id, { status: 'onsite' })

      await expectError(res, 409, 'INVALID_TRANSITION')
      const [row] = await dispatchRows('ND-2042')
      expect(row!.status).toBe('assigned')
      expect((await ticketRow('ND-2042')).onsiteAt).toBeNull()
      expect((await eventsOf('ND-2042')).length).toBe(events)
    })

    it('ข้ามขั้นจาก assigned ไป done ตอบ 409 INVALID_TRANSITION', async () => {
      const created = await createDispatch()

      const res = await patchDispatch(created.id, { status: 'done' })

      await expectError(res, 409, 'INVALID_TRANSITION')
    })

    it('ข้ามขั้นจาก en_route ไป done ตอบ 409 INVALID_TRANSITION', async () => {
      const created = await createDispatch()
      await advanceTo(created.id, 'en_route')

      const res = await patchDispatch(created.id, { status: 'done' })

      await expectError(res, 409, 'INVALID_TRANSITION')
    })

    it.each([
      ['en_route', 'en_route'],
      ['onsite', 'onsite'],
      ['done', 'done']
    ] as const)('ส่งสถานะเดิมซ้ำ (%s → %s) ตอบ 409 INVALID_TRANSITION', async (current, again) => {
      const created = await createDispatch()
      await advanceTo(created.id, current)

      const res = await patchDispatch(created.id, { status: again })

      await expectError(res, 409, 'INVALID_TRANSITION')
    })

    it.each([
      ['onsite', 'en_route'],
      ['done', 'en_route'],
      ['done', 'onsite']
    ] as const)('ย้อนสถานะ (%s → %s) ตอบ 409 INVALID_TRANSITION', async (current, back) => {
      const created = await createDispatch()
      await advanceTo(created.id, current)
      const events = (await eventsOf('ND-2042')).length

      const res = await patchDispatch(created.id, { status: back })

      await expectError(res, 409, 'INVALID_TRANSITION')
      const [row] = await dispatchRows('ND-2042')
      expect(row!.status).toBe(current)
      expect((await eventsOf('ND-2042')).length).toBe(events)
    })

    it('ย้อนสถานะแล้ว onsite_at ที่เคยตั้งไว้ไม่ถูกเขียนทับ', async () => {
      const created = await createDispatch()
      const at = minutesFrom(TEST_NOW, 25)
      await patchDispatch(created.id, { status: 'en_route' })
      setClock(at)
      await patchDispatch(created.id, { status: 'onsite' })
      setClock(minutesFrom(TEST_NOW, 40))

      await patchDispatch(created.id, { status: 'en_route' })

      expect((await ticketRow('ND-2042')).onsiteAt).toBe(iso(at))
    })

    it('ตั้งสถานะ assigned ผ่าน PATCH ไม่ได้ (ตอบ 400 เพราะตั้งได้จาก POST เท่านั้น)', async () => {
      const created = await createDispatch()

      const res = await patchDispatch(created.id, { status: 'assigned' })

      await expectError(res, 400, 'VALIDATION_ERROR')
    })

    it('ตอบ 404 NOT_FOUND พร้อมหมายเลขเมื่อไม่พบ dispatch', async () => {
      const res = await patchDispatch(99, { status: 'en_route' })

      const body = await expectError(res, 404, 'NOT_FOUND')
      expect(body.error.message).toContain('99')
    })

    it.each(['abc', '0', '-1', '1.5', '1e2'])('ตอบ 400 เมื่อ id เป็น %s', async (id) => {
      const res = await patchDispatch(id, { status: 'en_route' })

      await expectError(res, 400, 'VALIDATION_ERROR')
    })

    it.each([
      ['ไม่ส่ง status', {}],
      ['status ไม่อยู่ในรายการ', { status: 'arrived' }],
      ['status เป็นตัวเลข', { status: 1 }],
      ['status เป็นข้อความว่าง', { status: '' }],
      ['status เป็น null', { status: null }]
    ])('ตอบ 400 เมื่อ Body ผิด: %s', async (_name, body) => {
      const created = await createDispatch()

      const res = await patchDispatch(created.id, body)

      await expectValidationError(res)
      const [row] = await dispatchRows('ND-2042')
      expect(row!.status).toBe('assigned')
    })

    it('ตอบ 400 เมื่อ Body ไม่ใช่ JSON ที่ถูกต้อง', async () => {
      const created = await createDispatch()

      const res = await patchDispatch(created.id, '{ status: ')

      await expectValidationError(res)
    })
  })
})
