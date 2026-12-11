# สเปก: ส่งช่างไปหน้างาน (Dispatch)

สถานะ: Implement แล้ว (AC-1 ถึง AC-6) เหลือข้อ 4 ของหัวข้อ 9 รอยืนยัน · ใช้ในงาน Day 2 · ข้อมูลทั้งหมดเป็นข้อมูลสมมติ

## 1. ขอบเขต

| AC   | สรุป                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------- |
| AC-1 | `GET /api/tickets/:code/engineer-suggestions` คืนช่างที่ไม่ใช่ `off` เรียงตาม ETA น้อยไปมาก                        |
| AC-2 | ETA = ปัดขึ้น(กม. ÷ 30 × 60) + เวลาเตรียมตัว (ว่าง 10 / ทำงานอื่น 40) ระยะทางแบบ Haversine                         |
| AC-3 | ช่างที่เดินทางหรืออยู่หน้างานของลูกค้ารายเดียวกันใช้ตำแหน่งหน้างานนั้นเป็นจุดเริ่ม ติด `sameCustomer: true` และเรียงขึ้นก่อนถ้าทัน SLA |
| AC-4 | แต่ละรายการบอก `fitsSla` / `lateByMinutes` เทียบเวลาที่เหลือของขั้น "ถึงหน้างาน" (ใช้ Logic SLA เดิม)                 |
| AC-5 | `POST /api/tickets/:code/dispatches` เฉพาะ Ticket ที่ต้องไปหน้างาน และมีการส่งที่ยังไม่จบได้ครั้งละ 1 รายการ            |
| AC-6 | `PATCH /api/dispatches/:id` เปลี่ยนสถานะตามลำดับ `assigned → en_route → onsite → done`                        |

นอกขอบเขต: หน้าจอ (UI), SLA Engine ใหม่ (Day 3), การคำนวณเวลาทำการ

## 2. ข้อมูลเดิมที่ใช้ (ตรวจจาก SQLite และ `apps/api/src/db/schema.ts`)

- `engineers`: `id, name, initials, team (network|server|onsite), status, lat, lng, current_site_id` โดย `lat/lng` คือตำแหน่งล่าสุด และ `current_site_id` คือหน้างานที่กำลังเดินทางไปหรืออยู่
- `engineers.status`: `available`, `busy`, `en_route`, `onsite`, `off`
- `sites`: `id, customer_id, name, address, lat, lng`
- `tickets`: `code, customer_id, contract_id, site_id (nullable), priority, status, requires_onsite, engineer_id, reported_at, acknowledged_at, onsite_at, ...` ตำแหน่งหน้างานต้อง Join `sites` ผ่าน `site_id`
- `ticket_events`: `ticket_id, kind, author, body, created_at` เหตุการณ์ระบบเดิมใช้ `kind = 'system'`, `author = 'ระบบ'`

## 3. Schema: เพิ่มตาราง `dispatches`

ยังไม่มีตารางนี้ ต้องเพิ่มใน `apps/api/src/db/schema.ts` แล้วสร้าง Migration ใหม่ด้วย `npm run db:generate` (ห้ามแก้ไฟล์ใน `apps/api/drizzle/` ที่มีอยู่)

| คอลัมน์         | ชนิด                      | หมายเหตุ                                                           |
| ------------- | ------------------------ | ----------------------------------------------------------------- |
| `id`          | integer PK autoincrement |                                                                   |
| `ticket_id`   | integer NOT NULL         | FK → `tickets.id`                                                 |
| `engineer_id` | text NOT NULL            | FK → `engineers.id`                                               |
| `status`      | text enum NOT NULL       | `assigned` \| `en_route` \| `onsite` \| `done` ค่าเริ่มต้น `assigned` |
| `eta_minutes` | integer NOT NULL         | ETA ณ ตอนส่ง                                                       |
| `created_at`  | text NOT NULL            | ISO 8601 UTC                                                      |
| `updated_at`  | text NOT NULL            | ISO 8601 UTC                                                      |

- Index `dispatches_ticket_idx` บน `(ticket_id, status)`
- กติกา "ส่งที่ยังไม่จบได้ครั้งละ 1 รายการต่อ Ticket" ตรวจใน Service ภายใน Transaction เดียวกับการ Insert และเสริมด้วย Partial unique index `ON dispatches (ticket_id) WHERE status <> 'done'` ใน Migration
- ไม่ Backfill: Ticket เดิมที่มี `engineer_id` อยู่แล้วจะไม่มีแถวใน `dispatches` จึงส่งช่างใหม่ได้

## 4. สูตรคำนวณ ETA (AC-2, AC-3)

```
distanceKm = haversine(จุดเริ่ม, หน้างานของ Ticket)      // R = 6371 กม.
travelMin  = ceil(distanceKm / 30 * 60)                    // ปัดขึ้นเฉพาะเวลาเดินทาง
prepMin    = 10 ถ้าช่าง status = available, 40 ถ้าไม่ใช่
etaMinutes = travelMin + prepMin
```

- จุดเริ่มปกติ = `engineers.lat/lng`
- AC-3: ถ้าช่างมี `status` เป็น `en_route` หรือ `onsite` และ `sites.customer_id` ของ `current_site_id` ตรงกับ `tickets.customer_id` ให้ใช้พิกัดของ `current_site_id` เป็นจุดเริ่ม และตั้ง `sameCustomer: true` (`origin: "site"`) นอกนั้น `sameCustomer: false` (`origin: "engineer"`)
- `distanceKm` ในผลลัพธ์ปัด 2 ตำแหน่ง (ใช้ค่าเต็มในการคำนวณ ETA)

## 5. GET `/api/tickets/:code/engineer-suggestions`

**Request**: ไม่มี Body, `:code` ตรวจด้วย `ticketCodeParam` (Zod)

**ขั้นตอน**

1. หา Ticket ตาม `code` (ไม่พบ → 404)
2. `requires_onsite` ต้องเป็น true (ไม่ใช่ → 422 `ONSITE_NOT_REQUIRED`)
3. ต้องมี `site_id` (ไม่มี → 422 `SITE_REQUIRED`)
4. ดึงช่างทุกคนที่ `status <> 'off'` คำนวณ ETA (หัวข้อ 4)
5. คำนวณเวลาที่เหลือของขั้น "ถึงหน้างาน" (หัวข้อ 8) แล้วคำนวณ `fitsSla` และ `lateByMinutes` ต่อช่าง
6. เรียงลำดับ: กลุ่มที่ `sameCustomer && fitsSla` ก่อน แล้วที่เหลือ ภายในแต่ละกลุ่มเรียง `etaMinutes` น้อยไปมาก เท่ากันเรียงตาม `engineerId`

**Response 200**

```json
{
  "ticket": { "code": "ND-1042", "onsiteRemainingMinutes": 30 },
  "items": [
    {
      "engineerId": "eng-sukanya",
      "name": "สุกัญญา กล้าหาญ",
      "initials": "สก",
      "team": "network",
      "status": "available",
      "etaMinutes": 20,
      "distanceKm": 4.84,
      "origin": "engineer",
      "sameCustomer": false,
      "fitsSla": true,
      "lateByMinutes": 0
    }
  ]
}
```

- `fitsSla = etaMinutes <= onsiteRemainingMinutes` ทัน → `lateByMinutes: 0` ไม่ทัน → `fitsSla: false`, `lateByMinutes = etaMinutes - onsiteRemainingMinutes`
- ถ้าเวลาที่เหลือติดลบ (เกิน SLA แล้ว) ช่างทุกคนไม่ทัน และ `lateByMinutes` นับรวมเวลาที่เกินมาแล้ว

**Error**

| Status | code                  | เมื่อ                  |
| ------ | --------------------- | -------------------- |
| 400    | `VALIDATION_ERROR`    | `:code` รูปแบบไม่ถูกต้อง |
| 404    | `NOT_FOUND`           | ไม่พบ Ticket          |
| 422    | `ONSITE_NOT_REQUIRED` | Ticket ไม่ต้องไปหน้างาน |
| 422    | `SITE_REQUIRED`       | Ticket ไม่ได้ระบุหน้างาน |

## 6. POST `/api/tickets/:code/dispatches` (AC-5)

**Request Body** (Zod): `{ "engineerId": string }`

**ขั้นตอน** (ทั้งหมดอยู่ใน Transaction เดียว)

1. ตรวจ Body (400), หา Ticket (404), หาช่าง (404)
2. `requires_onsite` เป็น false → 422 `ONSITE_NOT_REQUIRED`
3. ช่าง `status = 'off'` → 422 `ENGINEER_OFF`
4. มี dispatch ของ Ticket นี้ที่ `status <> 'done'` → 409 `DISPATCH_ALREADY_ACTIVE`
5. คำนวณ ETA แล้ว Insert `dispatches` (`status = 'assigned'`)
6. ตั้ง `tickets.engineer_id` เป็นช่างที่เลือก
7. เพิ่ม `ticket_events` (`system`, `ระบบ`): `ส่ง{ชื่อช่าง}ไปหน้างาน`

**Response 201**

```json
{
  "id": 7,
  "ticketCode": "ND-1042",
  "engineerId": "eng-sukanya",
  "status": "assigned",
  "etaMinutes": 20,
  "createdAt": "2026-12-03T07:00:00.000Z"
}
```

**Error**

| Status | code                                | เมื่อ                                   | ข้อความตัวอย่าง                                                                       |
| ------ | ----------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR` / `INVALID_JSON` | Body ผิดรูปแบบ                          |                                                                                    |
| 404    | `NOT_FOUND`                         | ไม่พบ Ticket หรือช่าง                    | ไม่พบ Ticket ND-9999 ตรวจเลข Ticket อีกครั้ง                                           |
| 422    | `ONSITE_NOT_REQUIRED`               | Ticket ไม่ต้องไปหน้างาน                  | ส่งช่างไม่ได้ Ticket ND-1042 ไม่ต้องไปหน้างาน แก้ไขจากระยะไกลหรือเปลี่ยนเป็นงานที่ต้องไปหน้างานก่อน |
| 422    | `SITE_REQUIRED`                     | Ticket ไม่ได้ระบุหน้างาน (คำนวณ ETA ไม่ได้) |
| 422    | `ENGINEER_OFF`                      | ช่างไม่ได้เข้างาน                         | ส่งสุกัญญาไม่ได้ ช่างไม่ได้เข้างาน เลือกช่างคนอื่น                                              |
| 409    | `DISPATCH_ALREADY_ACTIVE`           | มีการส่งที่ยังไม่จบ                         | ส่งช่างไม่ได้ Ticket ND-1042 มีช่างที่ยังทำงานอยู่ ปิดงานของช่างคนเดิมก่อนส่งคนใหม่                 |

## 7. PATCH `/api/dispatches/:id` (AC-6)

**Request Body** (Zod): `{ "status": "en_route" | "onsite" | "done" }` (`assigned` ตั้งได้จาก POST เท่านั้น) `:id` เป็นจำนวนเต็มบวก

**ลำดับที่อนุญาตเท่านั้น**: `assigned → en_route → onsite → done` ข้ามขั้น ย้อนกลับ หรือส่งสถานะเดิมซ้ำ → 409 `INVALID_TRANSITION`

**ขั้นตอน** (Transaction เดียว)

1. หา dispatch (404), ตรวจลำดับ (409)
2. อัปเดต `dispatches.status` และ `updated_at`
3. ถ้าสถานะใหม่คือ `onsite` → ตั้ง `tickets.onsite_at` เป็นเวลาปัจจุบัน
4. ทุกการเปลี่ยนสถานะ → เพิ่ม `ticket_events` (`kind = 'system'`, `author = 'ระบบ'`):

| สถานะใหม่   | body                         |
| ---------- | ---------------------------- |
| `en_route` | `{ชื่อช่าง}กำลังเดินทางไปหน้างาน`  |
| `onsite`   | `{ชื่อช่าง}ถึงหน้างานแล้ว`         |
| `done`     | `{ชื่อช่าง}ทำงานที่หน้างานเสร็จแล้ว` |

**Response 200**

```json
{
  "id": 7,
  "ticketCode": "ND-1042",
  "engineerId": "eng-sukanya",
  "status": "onsite",
  "etaMinutes": 20,
  "updatedAt": "2026-12-03T07:25:00.000Z"
}
```

**Error**

| Status | code                                | เมื่อ                       | ข้อความตัวอย่าง                                                     |
| ------ | ----------------------------------- | ------------------------- | ---------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR` / `INVALID_JSON` | `id` หรือ `status` ไม่ถูกต้อง |                                                                  |
| 404    | `NOT_FOUND`                         | ไม่พบ dispatch             | ไม่พบการส่งช่างหมายเลข 99 ตรวจหมายเลขอีกครั้ง                          |
| 409    | `INVALID_TRANSITION`                | ข้ามขั้นหรือย้อนสถานะ          | เปลี่ยนสถานะไม่ได้ จาก "ส่งแล้ว" ไป "ถึงหน้างาน" ต้องผ่าน "กำลังเดินทาง" ก่อน |

## 8. เวลาที่เหลือของขั้น "ถึงหน้างาน" (AC-4)

ใช้ `calcSla` เดิมใน `apps/api/src/legacy/sla.ts` ไปก่อน โดยไม่แก้ไฟล์และไม่ลอกรูปแบบ Legacy

- `calcSla` คืนเวลาของ "ขั้นถัดไป" ซึ่งไม่ใช่ขั้นถึงหน้างานเสมอ (ถ้ายังไม่ตอบรับจะคืนขั้นตอบรับ) จึงเรียกกับสำเนา Ticket ที่ตั้ง `acknowledgedAt` ไว้ (เช่น เท่ากับ `reportedAt`) และ `onsiteAt = null` เพื่อให้ได้ขั้น `onsite` แล้วใช้ `remainingMinutes`
- Wrapper อยู่ใน Service ของโมดูล `dispatches` พร้อมเทสต์ ครอบข้อจำกัดของ Legacy: นับนาฬิกาธรรมดา ไม่รู้จักเวลาทำการและวันหยุด (Standard และ Basic จะคลาดเคลื่อน) ให้เปลี่ยนเป็น SLA Engine เมื่อมี (Day 3) โดยไม่เปลี่ยน Contract ของ API นี้
- เป้าหมายถึงหน้างานตามสัญญา: Premium 2 ชม., Standard 4 ชม., Basic 1 วัน (ตามค่าใน Legacy)

## 9. ข้อสมมติและคำถามค้าง (ต้องยืนยันก่อน Implement)

1. **ช่าง `en_route`/`onsite` ของลูกค้าอื่น**: AC-2 ระบุแค่ "ว่าง" กับ "ทำงานอื่น" จึงสมมติว่า `busy`, `en_route`, `onsite` คือ "ทำงานอื่น" (+40 นาที) และใช้ตำแหน่ง `lat/lng` ของช่างเอง
2. **P4 (คำขอบริการ) ที่ต้องไปหน้างาน**: design.md ระบุว่า P4 ไม่มีขั้นถึงหน้างาน จึงสมมติ `onsiteRemainingMinutes: null` และ `fitsSla: true`, `lateByMinutes: 0`
3. **Ticket `waiting_customer`**: ยังคำนวณ `fitsSla` จากเวลาที่เหลือ ณ ตอนนี้ (ไม่นำช่วงหยุดนับมาหัก)
4. **ผลต่อ `engineers` และ `tickets.status`**: AC ไม่ได้ระบุ ข้อเสนอคือ `en_route` → ช่าง `en_route`, `current_site_id` = หน้างาน, Ticket `en_route`; `onsite` → ช่าง `onsite`; `done` → ช่าง `available`, `current_site_id = null` (ไม่ปิด Ticket อัตโนมัติ) ถ้าไม่ทำ AC-1 จะอ่านสถานะช่างที่ไม่ตรงความจริง **สเปกนี้ยังไม่รวมข้อ 4 จนกว่าจะยืนยัน**
5. **`author` ของเหตุการณ์**: API ยังไม่มีผู้ใช้/สิทธิ์ จึงใช้ "ระบบ"
6. **ชื่อใน Toast/ข้อความ**: ใช้ชื่อต้นของช่าง (เช่น "วิชัย") ให้ตรงกับ design.md หัวข้อ 7
7. **`tickets.onsite_at` เมื่อส่งช่างรอบใหม่หลัง `done`**: Implement ตั้งค่าใหม่ทับทุกครั้งที่ dispatch เป็น `onsite` (ไม่ล้างตอนส่งรอบใหม่) ยังไม่มีเทสต์ครอบ

## 10. ตัวอย่างการคำนวณ ETA

พิกัดจากข้อมูล Seed คำนวณด้วย Haversine (R = 6371 กม.)

|                  | ตัวอย่าง 1: ช่างว่าง                        | ตัวอย่าง 2: ช่างของลูกค้ารายเดียวกัน                                    |
| ---------------- | --------------------------------------- | ---------------------------------------------------------------- |
| หน้างานของ Ticket | `site-vejthara-opd` (13.7645, 100.5312) | `site-vejthara-admin` (13.7652, 100.5321)                        |
| ช่าง              | สุกัญญา `available` ที่ (13.7210, 100.5290) | วิชัย `en_route` ไป `site-vejthara-opd` (ลูกค้า cus-vejthara เดียวกัน) |
| จุดเริ่ม            | ตำแหน่งช่าง                               | พิกัดหน้างาน opd (13.7645, 100.5312)                                |
| ระยะทาง          | 4.8428 กม.                              | 0.1245 กม.                                                       |
| เวลาเดินทาง       | 4.8428 ÷ 30 × 60 = 9.69 → **10 นาที**    | 0.1245 ÷ 30 × 60 = 0.25 → **1 นาที**                              |
| เวลาเตรียมตัว      | +10 (ว่าง)                               | +40 (ทำงานอื่น)                                                    |
| **ETA**          | **20 นาที**                              | **41 นาที** (`sameCustomer: true`)                                |

- ถ้าตัวอย่าง 2 ใช้ตำแหน่งช่างเอง (13.7563, 100.5418) ระยะ 1.4411 กม. → 2.88 → 3 + 40 = 43 นาที AC-3 จึงลด ETA ลง 2 นาที
- `fitsSla`: สมมติ Ticket Premium เหลือ 30 นาทีก่อนครบขั้น "ถึงหน้างาน" ตัวอย่าง 1 (ETA 20) → `fitsSla: true, lateByMinutes: 0`; ตัวอย่าง 2 (ETA 41) → `fitsSla: false, lateByMinutes: 11`
- ตัวอย่าง 2 ไม่ทัน SLA จึงไม่ถูกเลื่อนขึ้นก่อนตาม AC-3 (ต้อง `sameCustomer && fitsSla`) ลำดับในกรณีนี้คือสุกัญญา (20) แล้วจึงวิชัย (41)

## 11. เกณฑ์ทดสอบ (Vitest, `app.request()`, SQLite in-memory)

| AC   | กรณีทดสอบ                                                                                                            |
| ---- | ------------------------------------------------------------------------------------------------------------------- |
| AC-1 | ไม่มีช่าง `off` ในผลลัพธ์; เรียง ETA น้อยไปมาก; 404 Ticket ไม่พบ; 422 `ONSITE_NOT_REQUIRED`                                 |
| AC-2 | ตัวอย่าง 1 ได้ ETA 20; ช่าง `busy` ได้ prep 40; ปัดขึ้นที่ขอบ (เช่น 9.01 → 10)                                                 |
| AC-3 | ตัวอย่าง 2 ได้ ETA 41 และ `sameCustomer: true`; ทัน SLA ถูกเรียงขึ้นก่อน ไม่ทันไม่ถูกเลื่อน; ลูกค้าคนละราย `sameCustomer: false`     |
| AC-4 | `fitsSla: true` เมื่อ ETA เท่ากับเวลาที่เหลือพอดี; `lateByMinutes` ถูกต้องเมื่อไม่ทัน; ครบทุกระดับสัญญา                              |
| AC-5 | 201 สำเร็จ; 422 `ONSITE_NOT_REQUIRED`; 409 `DISPATCH_ALREADY_ACTIVE`; ส่งใหม่ได้หลัง `done`; 422 `ENGINEER_OFF`          |
| AC-6 | ผ่านครบ 3 ขั้น; ข้ามขั้น/ย้อน/ซ้ำ → 409 `INVALID_TRANSITION`; `onsite` ตั้ง `tickets.onsite_at`; ทุกขั้นเพิ่ม `ticket_events`; 404 |

## 12. ไฟล์ที่เกี่ยวข้องตอน Implement

- เพิ่ม: `apps/api/src/modules/dispatches/{dispatch-schema,dispatch-service,dispatch-routes}.ts` และ `dispatches.test.ts` (ตามรูปแบบ `modules/customers/`)
- แก้: `apps/api/src/db/schema.ts` (ตาราง `dispatches` และ Type), `apps/api/src/lib/errors.ts` (helper `conflict` สำหรับ 409), `apps/api/src/app.ts` (Mount `/api/dispatches` และเส้นทางย่อยของ `/api/tickets`)
- เพิ่ม: Migration ใหม่จาก `npm run db:generate`
