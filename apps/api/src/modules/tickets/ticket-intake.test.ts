import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import type { Db } from '../../db/client'
import { contracts, TICKET_CHANNELS, tickets } from '../../db/schema'
import { seedReference } from '../../db/seed'
import { createTestDb, seedBasic, TEST_NOW } from '../../db/test-utils'
import { nextTicketCode } from './ticket-code'
import { createTicket } from './ticket-service'

const validBody = {
  customerId: 'cus-vejthara',
  contractId: 'ma-2569-014',
  title: 'เครื่องพิมพ์ห้องจ่ายยาไม่พิมพ์',
  priority: 3,
  channel: 'phone',
  requiresOnsite: false
}

const post = (app: ReturnType<typeof createApp>, body: unknown) =>
  app.request('/api/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  })

const without = <K extends keyof typeof validBody>(key: K) =>
  Object.fromEntries(Object.entries(validBody).filter(([k]) => k !== key))

const countTickets = async (db: Db) => (await db.select().from(tickets)).length

describe('POST /api/tickets (AC-1, AC-3)', () => {
  let db: Db
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  it('สร้าง Ticket ได้ 201 พร้อมเลขถัดไป สถานะ new เวลารับแจ้ง และช่องทาง', async () => {
    const res = await post(app, validBody)

    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.code).toBe('ND-2045')
    expect(body.status).toBe('new')
    expect(body.reportedAt).toBe(TEST_NOW.toISOString())
    expect(body.channel).toBe('phone')
    expect(body.customerId).toBe('cus-vejthara')
    expect(body.contract.number).toBe('MA-2569-014')
  })

  it('บันทึกเหตุการณ์ "รับแจ้งเหตุ" และอ่านกลับได้จากรายละเอียด', async () => {
    await post(app, validBody)

    const detail = await (await app.request('/api/tickets/ND-2045')).json()
    expect(detail.channel).toBe('phone')
    expect(detail.events.map((e: { body: string }) => e.body)).toEqual(['รับแจ้งเหตุ ND-2045'])
  })

  it.each(TICKET_CHANNELS)('รับช่องทาง %s', async (channel) => {
    const res = await post(app, { ...validBody, channel })

    expect(res.status).toBe(201)
    expect((await res.json()).channel).toBe(channel)
  })

  it.each([1, 4])('รับความสำคัญ P%i', async (priority) => {
    const res = await post(app, { ...validBody, priority })

    expect(res.status).toBe(201)
    expect((await res.json()).priority).toBe(priority)
  })

  it('เรื่องยาว 200 ตัวอักษรผ่าน และเว้นวรรคหัวท้ายถูกตัด', async () => {
    const res = await post(app, { ...validBody, title: `  ${'ก'.repeat(200)}  ` })

    expect(res.status).toBe(201)
    expect((await res.json()).title).toBe('ก'.repeat(200))
  })

  it('ไม่ส่ง requiresOnsite ถือว่าไม่ต้องไปหน้างาน', async () => {
    const res = await post(app, without('requiresOnsite'))

    expect(res.status).toBe(201)
    expect((await res.json()).requiresOnsite).toBe(false)
  })

  // [ชื่อกรณี, body, ข้อความไทยของช่องที่ผิดที่ต้องปรากฏ]
  const invalidCases: [string, unknown, string][] = [
    ['ไม่ส่ง customerId', without('customerId'), 'ต้องเลือกลูกค้า'],
    ['customerId ว่าง', { ...validBody, customerId: '' }, 'ต้องเลือกลูกค้า'],
    ['customerId ผิดชนิด', { ...validBody, customerId: 5 }, 'ต้องเลือกลูกค้า'],
    ['ไม่ส่ง contractId', without('contractId'), 'ต้องเลือกสัญญา'],
    ['contractId ผิดชนิด', { ...validBody, contractId: null }, 'ต้องเลือกสัญญา'],
    ['ไม่ส่งเรื่อง', without('title'), 'ต้องระบุเรื่อง'],
    ['เรื่องว่าง', { ...validBody, title: '' }, 'ต้องระบุเรื่อง'],
    ['เรื่องมีแต่ช่องว่าง', { ...validBody, title: '   ' }, 'ต้องระบุเรื่อง'],
    ['เรื่องผิดชนิด', { ...validBody, title: 123 }, 'ต้องระบุเรื่อง'],
    ['เรื่อง 201 ตัวอักษร', { ...validBody, title: 'ก'.repeat(201) }, 'เรื่องยาวเกิน 200'],
    ['ไม่ส่ง priority', without('priority'), 'ต้องเลือกระดับความสำคัญ'],
    ['priority เป็นข้อความ', { ...validBody, priority: '3' }, 'ต้องเลือกระดับความสำคัญ'],
    ['priority 0', { ...validBody, priority: 0 }, 'ระดับความสำคัญต้องเป็น 1 ถึง 4'],
    ['priority 5', { ...validBody, priority: 5 }, 'ระดับความสำคัญต้องเป็น 1 ถึง 4'],
    ['priority 1.5', { ...validBody, priority: 1.5 }, 'ระดับความสำคัญต้องเป็นจำนวนเต็ม'],
    ['ไม่ส่ง channel', without('channel'), 'ต้องเลือกช่องทางที่ลูกค้าแจ้ง'],
    ['channel นอกรายการ', { ...validBody, channel: 'fax' }, 'ต้องเลือกช่องทางที่ลูกค้าแจ้ง'],
    ['channel ผิดชนิด', { ...validBody, channel: 1 }, 'ต้องเลือกช่องทางที่ลูกค้าแจ้ง'],
    ['requiresOnsite ผิดชนิด', { ...validBody, requiresOnsite: 'yes' }, 'ต้องไปหน้างาน'],
    ['description ผิดชนิด', { ...validBody, description: 5 }, 'รายละเอียด'],
    ['body เป็น null', null, 'ข้อมูลที่ส่งมาต้องเป็นออบเจ็กต์']
  ]

  it.each(invalidCases)('%s → 400 ข้อความไทย ไม่สร้าง Ticket', async (_name, body, expected) => {
    const before = await countTickets(db)
    const res = await post(app, body)

    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error.code).toBe('VALIDATION_ERROR')
    expect(json.error.message).toContain(expected)
    expect(json.error.message).not.toMatch(/Invalid|expected|received|Too (small|big)/)
    expect(await countTickets(db)).toBe(before)
  })

  it('JSON เสียตอบ 400 INVALID_JSON', async () => {
    const res = await post(app, '{"customerId": ')

    expect(res.status).toBe(400)
    expect((await res.json()).error.code).toBe('INVALID_JSON')
  })
})

describe('สัญญาของ Ticket (AC-2)', () => {
  let db: Db
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  const expectRejected = async (
    body: unknown,
    code: string,
    message?: string,
    appUnderTest = app
  ) => {
    const before = await countTickets(db)
    const res = await post(appUnderTest, body)

    expect(res.status).toBe(422)
    const json = await res.json()
    expect(json.error.code).toBe(code)
    if (message) expect(json.error.message).toBe(message)
    expect(json.error.message).toMatch(/[ก-๙]/)
    expect(await countTickets(db)).toBe(before)
  }

  it('สัญญาที่ยังใช้งานของลูกค้าผ่าน', async () => {
    const res = await post(app, {
      ...validBody,
      customerId: 'cus-pruksa-foods',
      contractId: 'ma-2569-008'
    })

    expect(res.status).toBe(201)
  })

  it('สัญญาหมดอายุ (MA-2568-031) ตอบ 422 ด้วยข้อความตาม design.md', async () => {
    await expectRejected(
      { ...validBody, customerId: 'cus-pruksa-foods', contractId: 'ma-2568-031' },
      'CONTRACT_EXPIRED',
      'บันทึกไม่ได้ สัญญา MA-2568-031 สิ้นสุดแล้วเมื่อ 30 ก.ย. 2569 เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า'
    )
  })

  it('สัญญาเป็นของลูกค้าอื่น ตอบ 422', async () => {
    await expectRejected({ ...validBody, contractId: 'ma-2569-003' }, 'CONTRACT_CUSTOMER_MISMATCH')
  })

  it('ไม่มีสัญญารหัสนี้ ตอบ 422', async () => {
    await expectRejected({ ...validBody, contractId: 'ma-9999-999' }, 'CONTRACT_NOT_FOUND')
  })

  it('ไม่มีลูกค้ารหัสนี้ ตอบ 422', async () => {
    await expectRejected({ ...validBody, customerId: 'cus-nobody' }, 'CUSTOMER_NOT_FOUND')
  })

  it('siteId ไม่ใช่ของลูกค้า หรือไม่มีอยู่จริง ตอบ 422', async () => {
    await expectRejected({ ...validBody, siteId: 'site-napalai-bangna' }, 'SITE_CUSTOMER_MISMATCH')
    await expectRejected({ ...validBody, siteId: 'site-nowhere' }, 'SITE_NOT_FOUND')
  })

  it('siteId ของลูกค้าเองผ่าน', async () => {
    const res = await post(app, { ...validBody, siteId: 'site-vejthara-opd' })

    expect(res.status).toBe(201)
    expect((await res.json()).siteId).toBe('site-vejthara-opd')
  })

  it('สัญญาที่ยังไม่ถึงวันเริ่ม ตอบ 422', async () => {
    await db.insert(contracts).values({
      id: 'ma-future',
      number: 'MA-2570-001',
      customerId: 'cus-vejthara',
      tier: 'premium',
      startDate: '2027-01-01',
      endDate: '2027-12-31'
    })

    await expectRejected(
      { ...validBody, contractId: 'ma-future' },
      'CONTRACT_NOT_STARTED',
      'บันทึกไม่ได้ สัญญา MA-2570-001 จะเริ่มใช้งานวันที่ 1 ม.ค. 2570 เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า'
    )
  })

  describe('ขอบวันที่ตามเวลาไทย (UTC+7)', () => {
    const appAt = (iso: string) => createApp({ db, now: () => new Date(iso) })
    const napalai = { ...validBody, customerId: 'cus-napalai-logis', contractId: 'ma-2569-003' }

    it('วันสิ้นสุดสัญญายังใช้ได้ถึง 23:59 ไทย', async () => {
      // ma-2569-003 สิ้นสุด 2026-12-31
      const res = await post(appAt('2026-12-31T16:59:59.000Z'), napalai)

      expect(res.status).toBe(201)
    })

    it('เที่ยงคืนไทยของวันถัดจากวันสิ้นสุดได้ 422', async () => {
      await expectRejected(
        napalai,
        'CONTRACT_EXPIRED',
        'บันทึกไม่ได้ สัญญา MA-2569-003 สิ้นสุดแล้วเมื่อ 31 ธ.ค. 2569 เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า',
        appAt('2026-12-31T17:00:00.000Z')
      )
    })

    describe('วันเริ่มสัญญา', () => {
      beforeEach(async () => {
        await db.insert(contracts).values({
          id: 'ma-starts-dec-4',
          number: 'MA-2569-099',
          customerId: 'cus-vejthara',
          tier: 'premium',
          startDate: '2026-12-04',
          endDate: '2027-12-03'
        })
      })

      it('ก่อนเที่ยงคืนไทยของวันเริ่มยังได้ 422', async () => {
        await expectRejected(
          { ...validBody, contractId: 'ma-starts-dec-4' },
          'CONTRACT_NOT_STARTED',
          undefined,
          appAt('2026-12-03T16:59:59.000Z')
        )
      })

      it('เที่ยงคืนไทยของวันเริ่มผ่าน', async () => {
        const res = await post(appAt('2026-12-03T17:00:00.000Z'), {
          ...validBody,
          contractId: 'ma-starts-dec-4'
        })

        expect(res.status).toBe(201)
      })
    })
  })
})

describe('เลข Ticket (docs/issues/001-duplicate-ticket-code.md)', () => {
  const insertCodes = async (db: Db, numbers: number[]) => {
    await db.insert(tickets).values(
      numbers.map((n) => ({
        code: `ND-${n}`,
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        title: `ตั๋วเก่า ${n}`,
        priority: 3,
        reportedAt: TEST_NOW.toISOString()
      }))
    )
  }

  const input = {
    customerId: 'cus-vejthara',
    contractId: 'ma-2569-014',
    title: 'ใหม่',
    priority: 3,
    channel: 'phone' as const,
    requiresOnsite: false
  }

  it('มี ND-1 ถึง ND-1000 แล้วต้องได้ ND-1001', async () => {
    const db = createTestDb()
    await seedReference(db) // ไม่มี Ticket ตั้งต้น เหลือเฉพาะ ND-1..ND-1000
    await insertCodes(
      db,
      Array.from({ length: 1000 }, (_, i) => i + 1)
    )

    expect(await nextTicketCode(db)).toBe('ND-1001')
    const ticket = await createTicket(db, input, TEST_NOW)
    expect(ticket.code).toBe('ND-1001')
  })

  it('มี ND-9 กับ ND-10 ได้ ND-11', async () => {
    const db = createTestDb()
    await seedReference(db)
    await insertCodes(db, [9, 10])

    expect(await nextTicketCode(db)).toBe('ND-11')
  })

  it('มี ND-9999 กับ ND-10000 ได้ ND-10001', async () => {
    const db = createTestDb()
    await seedReference(db)
    await insertCodes(db, [9999, 10000])

    expect(await nextTicketCode(db)).toBe('ND-10001')
  })

  it('สร้างพร้อมกัน 2 คำขอได้คนละเลข', async () => {
    const db = createTestDb()
    await seedBasic(db)
    const app = createApp({ db, now: () => TEST_NOW })

    const [a, b] = await Promise.all([post(app, validBody), post(app, validBody)])

    expect([a.status, b.status]).toEqual([201, 201])
    const codes = [(await a.json()).code, (await b.json()).code].sort()
    expect(codes).toEqual(['ND-2045', 'ND-2046'])
  })
})
