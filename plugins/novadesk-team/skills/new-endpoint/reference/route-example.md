# ตัวอย่าง: POST /api/tickets (โมดูล tickets)

ต้นแบบของ Schema, Route, Service และเทสต์ ตัดจาก `apps/api/src/modules/tickets/` ให้สั้นลง

## Schema (`ticket-schema.ts`)

ตรวจ Input ด้วย Zod ข้อความ Error เป็นภาษาไทย บอกว่าผิดอะไรและต้องทำอะไรต่อ ใช้ `z.infer` เป็น Type ของ Service

```ts
const MSG = {
  body: 'ข้อมูลที่ส่งมาต้องเป็นออบเจ็กต์ ตรวจรูปแบบข้อมูลอีกครั้ง',
  customer: 'ต้องเลือกลูกค้า',
  title: 'ต้องระบุเรื่อง',
  priority: 'ต้องเลือกระดับความสำคัญ'
  // ...
}

export const createTicketInput = z.object(
  {
    customerId: z.string({ error: MSG.customer }).min(1, MSG.customer),
    title: z.string({ error: MSG.title }).trim().min(1, MSG.title).max(200),
    priority: z.number({ error: MSG.priority }).int().min(1).max(4),
    channel: z.enum(TICKET_CHANNELS, { error: MSG.channel }),
    requiresOnsite: z.boolean().default(false)
    // ...
  },
  { error: MSG.body }
)
export type CreateTicketInput = z.infer<typeof createTicketInput>
```

## Route (`ticket-routes.ts`)

Route บาง: ตรวจ Input แล้วเรียก Service เท่านั้น ส่ง `db` และ `now` เข้ามาจาก `createApp`

```ts
export const ticketRoutes = (db: Db, now: () => Date) =>
  new Hono()
    .post('/', async (c) => {
      const input = parseOrThrow(createTicketInput, await readJson(c.req))
      return c.json(await createTicket(db, input, now()), 201)
    })
    .get('/:code', async (c) => {
      const { code } = parseOrThrow(ticketCodeParam, c.req.param())
      return c.json(await getTicketByCode(db, code, now()))
    })
```

ผูกใน `app.ts`: `app.route('/api/tickets', ticketRoutes(db, now))`

## Service (`ticket-service.ts`)

Logic ทั้งหมดอยู่ที่นี่ รับ `db` ผ่านพารามิเตอร์ ตรวจกฎธุรกิจก่อนเขียนข้อมูล โยน `AppError` ที่มี `code` แบบ UPPER_SNAKE_CASE

```ts
export const createTicket = async (db: Db, input: CreateTicketInput, now: Date) => {
  const reportedAt = now.toISOString()
  const contract = await assertContractUsable(db, input, now) // 404 / 422 CONTRACT_EXPIRED

  const [ticket] = await db
    .insert(tickets)
    .values({ ...input, code: await nextTicketCode(db), status: 'new', reportedAt })
    .returning()

  await db.insert(ticketEvents).values({
    ticketId: ticket.id,
    kind: 'system',
    author: 'ระบบ',
    body: `รับแจ้งเหตุ ${ticket.code}`,
    createdAt: reportedAt
  })
  return { ...ticket, contract }
}
```

## เทสต์ (`ticket-intake.test.ts`)

ใช้ `app.request()` กับ SQLite in-memory และฉีดเวลาคงที่ผ่าน `now` ครอบอย่างน้อย: สำเร็จ, 400, 404 และกฎธุรกิจที่ละเมิด (409 หรือ 422)

```ts
beforeEach(async () => {
  db = createTestDb()
  await seedBasic(db)
  app = createApp({ db, now: () => TEST_NOW })
})

it('สร้าง Ticket ได้ 201 พร้อมเลขถัดไป สถานะ new และเวลารับแจ้ง', async () => {
  const res = await post(app, validBody)

  expect(res.status).toBe(201)
  const body = await res.json()
  expect(body.code).toBe('ND-2045')
  expect(body.status).toBe('new')
  expect(body.reportedAt).toBe(TEST_NOW.toISOString())
})

it('ตอบ 400 VALIDATION_ERROR เมื่อไม่ส่งเรื่อง', async () => {
  const res = await post(app, without('title'))

  expect(res.status).toBe(400)
  expect((await res.json()).error.code).toBe('VALIDATION_ERROR')
})
```
