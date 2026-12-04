# แผนพัฒนา: รับแจ้งเหตุและค้นหา Ticket (AC-1 ถึง AC-6)

## Context
ตอนนี้ยังไม่มี `POST /api/tickets` ไม่มีการค้นหา และหน้า `/tickets` เป็นตารางพื้นฐาน เป้าหมายคือให้ครบ AC-1 ถึง AC-6 โดยทำ API ให้ผ่านเทสต์ก่อน แล้วค่อยทำ UI

ข้อจำกัด: ไม่ติดตั้ง Package ใหม่, ไม่แก้ไฟล์ใน `apps/api/src/legacy/` (เรียกใช้ได้), ไม่แก้ Migration เดิม

## ข้อตัดสินใจ

**ยืนยันแล้ว**
- `channel`: `phone`, `email`, `line`, `portal` คอลัมน์ nullable (Ticket เก่าว่าง) และบังคับใน Zod เมื่อสร้างใหม่
- "ตัวกรองสัญญา" คือระดับสัญญา (`tier`)
- ฟอร์มรับแจ้งเหตุเป็น Dialog บนหน้าคิวงาน ช่องตาม AC-1
- UI ทำตาม AC และหน้าตาแถวตาม Mockup รวมการเรียงตาม SLA ที่เหลือ

**ข้อสมมติของผม (ค้านได้ก่อนอนุมัติ)**
1. สัญญาที่ยังไม่ถึงวันเริ่ม, ไม่มีอยู่จริง หรือ `siteId` ไม่ใช่ของลูกค้า ตอบ 422 ด้วย
2. ไม่ส่ง `status` = แสดงเฉพาะที่ยังไม่ปิด (`q` ค้นในชุดนี้) จะดูใบที่ปิดแล้วต้องส่ง `status=resolved`
3. แถวที่ไม่มีช่าง แสดงวงเส้นประกับข้อความ "ยังไม่มีช่าง" ไม่ใช่ลิงก์ "ส่งช่าง" เพราะยังไม่มีหน้าส่งช่าง
4. Dialog แสดงสัญญาทั้งหมดของลูกค้าพร้อมวันสิ้นสุด ให้ API เป็นผู้ตัดสิน
5. บันทึกสำเร็จแสดง "รับแจ้งเหตุแล้ว ND-xxxx" และโหลดรายการใหม่
6. ค้นไม่เจอแสดง "ไม่พบ Ticket ที่ตรงกับการค้นหา ลองคำค้นอื่นหรือล้างตัวกรอง"
7. แก้บั๊กออกเลข Ticket ในรอบนี้ เพราะเปิด POST แล้วจะกระทบจริง

## ลำดับงาน

**ขั้น 0: บันทึกแผน** เขียนแผนนี้ทั้งฉบับเป็น `docs/plans/day1-ticket-intake.md` (ไฟล์ใหม่) ก่อนแตะโค้ด แล้ว**หยุดรอคำสั่งเริ่มขั้น A** การอนุมัติแผนตอนนี้จึงทำแค่ขั้นนี้

**ก่อนเริ่มแก้โค้ด:** คัดลอกไฟล์ที่จะแก้ไป `C:\dev\novadesk-backup\<วันเวลา>\` (นอก repo)

### ขั้น A: API
- **A1 Migration:** เพิ่ม `TICKET_CHANNELS` และ `channel: text('channel', { enum: TICKET_CHANNELS })` แล้ว `npm run db:generate` ตรวจว่า SQL มีแค่ `ALTER TABLE tickets ADD channel text`
- **A2 ออกเลข** (`docs/issues/001-duplicate-ticket-code.md`): เขียนเทสต์ก่อน โดยมี `ND-1` ถึง `ND-1000` แล้วต้องได้ `ND-1001` และเห็นเทสต์ไม่ผ่านก่อนแก้ จากนั้นใน `ticket-code.ts` เรียงตาม `cast(substr(code, 4) as integer)` แทนการเรียงข้อความ ใน `createTicket` ถ้าชน unique ของ `code` ให้ออกเลขใหม่ ลองไม่เกิน 3 ครั้ง
- **A3 POST (AC-1 ถึง 3):**
  - Zod: เพิ่ม `channel` และใส่ข้อความไทยทุก field รวมกรณีไม่ส่งหรือผิดชนิด
  - ตรวจสัญญาก่อนออกเลข โดยใช้ `isContractActive` (`contract-service.ts`) กับวันที่ตามเวลาไทย (UTC+7)
  - ข้อความหมดอายุตาม design.md: "บันทึกไม่ได้ สัญญา MA-2568-031 สิ้นสุดแล้วเมื่อ 30 ก.ย. 2569 เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า" (เรียก `formatThaiDate` จาก legacy)
  - Route ตอบ 201, JSON เสียตอบ 400 `INVALID_JSON`
- **A4 ค้นหา (AC-4):**
  - `listTicketsQuery`: `q`, `status`, `tier`, `customerId` (ค่าว่างถือว่าไม่ส่ง)
  - กรองใน SQL บน join `ticketRows` ที่มีอยู่ ใช้ `instr(lower(...), lower(q))` เพื่อให้ `%` และ `_` เป็นตัวอักษรธรรมดา
  - เรียงตาม `sla.remainingMinutes` น้อยไปมาก หยุดนับอยู่ท้าย เท่ากันเรียงตามเลข ส่วนใบที่ปิดแล้วเรียงเลขใหม่ไปเก่า
  - ยังใช้ `toTicketRow` จาก legacy คืน `{ items, total }` เหมือนเดิม

**จุดหยุด:** `npm test` และ `npm run typecheck` ผ่าน สรุปให้ตรวจก่อนเริ่ม UI

### ขั้น B: UI (AC-5, AC-6)
- **B1 แถวตาราง:** SLA ใช้ `.fuse` (มีใน `novadesk.css`), เส้นซ้าย 3px เฉพาะ `risk`/`breach`, Avatar ช่าง ใช้ `TierBadge`, `PriorityBars`, `StatusLabel` เดิม
- **B2 แถบบนและตัวกรอง:** ช่องค้นหา (หน่วง 300ms, ยกเลิกคำขอเก่า), ปุ่ม "รับแจ้งเหตุ", `<select>` ลูกค้าและระดับสัญญา, ข้อความ "เรียงตาม" และข้อความใต้หัวข้อ
- **B3 ปุ่ม `/`:** โฟกัสช่องค้นหา ยกเว้นตอนพิมพ์ในช่องอื่น, กดร่วม Ctrl/Alt/Meta หรือ Dialog เปิดอยู่
- **B4 Dialog:** ใช้ `<dialog>.showModal()`
  - ช่อง: ลูกค้า, สัญญา (เปิดเมื่อเลือกลูกค้าแล้ว และล้างเมื่อเปลี่ยนลูกค้า), เรื่อง, ระดับ, ช่องทางแจ้ง, ต้องไปหน้างาน
  - ไม่เลือกค่าใดไว้ล่วงหน้า, แสดง Error ภาษาไทยจาก API ใน Dialog โดยไม่ล้างข้อมูล, กันกดบันทึกซ้ำ
  - ใช้ Token และไอคอน `lucide-react` เท่านั้น

## ไฟล์ที่จะแก้

**API** (`apps/api/`)
- `src/db/schema.ts`
- `drizzle/meta/_journal.json` (drizzle-kit แก้เอง)
- `src/lib/errors.ts`: เพิ่ม helper 422
- `src/modules/contracts/contract-service.ts`: ตัวช่วยวันที่ไทย
- `src/modules/tickets/ticket-schema.ts`, `ticket-service.ts`, `ticket-routes.ts`, `ticket-code.ts`
- `src/modules/tickets/tickets.test.ts`: เทสต์ลำดับเดิมเปลี่ยนเป็น 2038, 2040, 2042, 2044, 2027 และเติม `channel` ในเทสต์ `createTicket`

**UI** (`apps/web/src/`)
- `pages/TicketListPage.tsx`
- `components/AppLayout.tsx`: ย้าย padding ออกจาก `<main>` ให้แถบบนเต็มความกว้าง
- `lib/api.ts`: เพิ่ม `postJson` และชนิดข้อมูลลูกค้า สัญญา ช่องทาง

## ไฟล์ที่จะสร้าง

**API** (`apps/api/`)
- `drizzle/0002_*.sql` และ `drizzle/meta/0002_snapshot.json` (จาก `db:generate`)
- `src/modules/tickets/ticket-sort.ts`
- `src/modules/tickets/ticket-intake.test.ts`
- `src/modules/tickets/ticket-search.test.ts`

**UI** (`apps/web/src/components/`)
- `SlaFuse.tsx`, `EngineerCell.tsx`, `TicketTable.tsx`, `TicketFilters.tsx`, `NewTicketDialog.tsx`

## เทสต์
เขียนเทสต์ก่อนโค้ดในแต่ละขั้น ใช้ `app.request()`, `createTestDb`, `seedBasic`, `TEST_NOW`

| เรื่อง | กรณีปกติ | กรณีขอบ |
|---|---|---|
| สร้าง (AC-1, 3) | 201, `ND-2045`, `new`, `reportedAt`, `channel` ถูกบันทึก, มี event, ครบทั้ง 4 ช่องทาง, P1 และ P4 | ขาด field, ผิดชนิด, priority 0/5/1.5, channel นอกรายการ, เรื่องว่างหรือ 201 ตัว (200 ผ่าน), JSON เสีย; ทุกกรณีเป็น 400 ข้อความไทย |
| สัญญา (AC-2) | สัญญาของลูกค้าที่ยังใช้งาน | หมดอายุ `ma-2568-031` (ตรวจข้อความตรงตัว), ผิดลูกค้า, ไม่มีสัญญา, ยังไม่เริ่ม, `siteId` ผิดลูกค้า; เป็น 422 และไม่มี Ticket เพิ่ม |
| ขอบวันที่ | วันสิ้นสุดยังใช้ได้ | `ma-2569-003`: 31 ธ.ค. 23:59 ไทยผ่าน, 1 ม.ค. 00:00 ได้ 422; ทดสอบวันเริ่มแบบเดียวกัน |
| เลข Ticket | ต่อจากเลขล่าสุด | ฐานว่าง, มี ND-9 กับ ND-10 ได้ ND-11, ND-9999 กับ ND-10000, สร้างพร้อมกัน 2 คำขอได้คนละเลข |
| ค้นหา (AC-4) | ด้วยเลข, เรื่อง, ชื่อลูกค้า, เลขสัญญา; กรอง `status`, `tier`, `customerId` | ตัวพิมพ์เล็กใหญ่, `%` และ `_`, ช่องว่างหัวท้าย, ค่าว่าง, ไม่พบ, ใช้หลายตัวกรองพร้อมกัน, `status`/`tier` ผิดได้ 400, `status=resolved` |
| ลำดับ | เหลือน้อยไปมาก | เกินเวลา (ค่าติดลบ) อยู่บนสุด, หยุดนับอยู่ท้าย, เวลาเท่ากัน |
| SLA ที่แสดง (AC-6) | `ok`, `risk`, `breach`, `paused` ผ่าน API | ครบ Premium, Standard, **Basic**, P4 และขอบ 25%; เทสต์อยู่ใน `modules/tickets/` ไม่แตะ legacy |

เว็บยังไม่มีเครื่องมือเทสต์ และห้ามติดตั้งเพิ่ม จึงตรวจ UI ด้วยมือตามหัวข้อถัดไป

## วิธีตรวจผล
1. `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
2. `git diff --stat` ต้องไม่มีไฟล์ใน `legacy/`, `drizzle/0000*`, `drizzle/0001*` และ `package.json`
3. ฐานพัฒนา: **ขออนุญาตก่อน** สำรอง `apps/api/data/novadesk.db*` แล้ว `npm run db:reset` (ข้อมูลเดิมถูกลบ)
4. `npm run dev` แล้วลองบนหน้าจริงในเบราว์เซอร์:
   - กด `/`, ค้นหาทั้ง 4 แบบ, ใช้ตัวกรองร่วมกัน, ค้นไม่เจอ
   - เปิด Dialog, บันทึกโดยไม่เลือกลูกค้าและสัญญา, เลือกสัญญาหมดอายุ (พฤกษาฟู้ดส์), บันทึกสำเร็จ
   - ใช้คีย์บอร์ดอย่างเดียว (Tab, Enter, Esc) และปิด API เพื่อดูข้อความ Error
5. `npm run shot -- /tickets` เทียบกับ `01-ticket-list.png` และรายงานจุดที่ต่าง ภาพ Dialog ถ่ายแยกจากเบราว์เซอร์

## สิ่งที่อยู่นอกขอบเขต
- แท็บกรอง, ตัวกรองทีมและช่าง, เมนูซ้ายที่เหลือ, แบ่งหน้า
- ส่งช่าง และหน้ารายละเอียด Ticket
- SLA Engine, เวลาทำการ, วันหยุด, การหักช่วงรอลูกค้า (`modules/sla/`)
- ช่อง `siteId` และ `description` ใน Dialog (API ยังรับได้)
- ตัวกรองตามเลขสัญญา (`contractId`)
- Transaction ครอบ Ticket กับ event
- Authentication และสิทธิ์ผู้ใช้
- Commit, push และเปิด PR (ทำเมื่อสั่ง และต้องให้ทีมรีวิวก่อนรวม)

## ข้อจำกัดที่ต้องรู้
- ตัวเลข SLA ของ Standard และ Basic ยังนับตามนาฬิกาปกติ จึงต่างจาก Mockup และลำดับในคิวอาจไม่ตรงกับสัญญาจริง
- design.md ข้อ 9.5 ให้ทดสอบ Logic SLA ครบก่อนแสดง เทสต์ในแผนนี้ยืนยันเพียงพฤติกรรมของ legacy ตามที่ AC-6 ให้ใช้ไปก่อน
