# HANDOFF: Day 1 รับแจ้งเหตุและค้นหา Ticket (AC-1 ถึง AC-6)

สาขา `feature/ticket-intake` ยังไม่ commit แผนอยู่ที่ `docs/plans/day1-ticket-intake.md`

## ทำเสร็จวันนี้
- **API (AC-1 ถึง 4):** `POST /api/tickets`, ตรวจสัญญาด้วยเวลาไทย (422), ค้นหา/กรอง `q status tier customerId`, เรียงตาม SLA ที่เหลือ
- **แก้บั๊ก** `docs/issues/001-duplicate-ticket-code.md` (เลขชน ND-1000) พร้อม retry ไม่เกิน 3 ครั้ง
- **UI (AC-5, 6):** แถบค้นหา + ปุ่ม `/`, ตัวกรองลูกค้า/ระดับสัญญา, ตารางตาม Mockup, Dialog รับแจ้งเหตุ
- ตรวจแล้ว: `npm test` 107 ผ่าน, typecheck และ lint ผ่าน, ทดสอบหน้าจริงด้วย Playwright

## ไฟล์สำคัญ
- API: `apps/api/src/modules/tickets/` (`ticket-service.ts`, `ticket-schema.ts`, `ticket-sort.ts`, `ticket-code.ts`), `drizzle/0002_*.sql`
- เทสต์ใหม่: `ticket-intake.test.ts`, `ticket-search.test.ts`, `ticket-sla-display.test.ts`
- UI: `apps/web/src/pages/TicketListPage.tsx`, `components/{TicketTable,TicketFilters,NewTicketDialog,SlaFuse,EngineerCell}.tsx`, `lib/api.ts`

## ยังค้าง
- Commit/push/PR (รอสั่ง ต้องแนบภาพเทียบ Mockup และให้ทีมรีวิว)
- นอกขอบเขตรอบนี้: แท็บกรอง, ตัวกรองทีม/ช่าง, เมนูซ้ายที่เหลือ, แบ่งหน้า, ส่งช่าง, หน้ารายละเอียด Ticket
- ยังไม่ได้ทดสอบ Tab ล้วนแบบเต็มรอบ (ทดสอบแค่ Enter, Esc, `/`)
- ภาพ Dialog อยู่ใน scratchpad ไม่ได้อยู่ใน repo ถ่ายใหม่ก่อนแนบ PR

## ข้อควรระวัง
- **ฐานพัฒนาเก่าจะพัง** (`no such column: tickets.channel`) ต้อง `npm run db:reset` (เขียนทับข้อมูลเดิม) `server.ts` ไม่รัน Migration เอง บอกทีมตอนเปิด PR
- ฐานพัฒนามี Ticket ทดสอบ ND-2045 อยู่ ลบด้วย `db:reset`
- SLA ของ Standard/Basic นับตามนาฬิกาปกติ (legacy) จึงต่างจาก Mockup และลำดับคิวอาจไม่ตรงสัญญาจริง; design.md ข้อ 9.5 ต้องมี Unit Test SLA ก่อนแสดง (Day 3)
- อย่าแก้ `apps/api/src/legacy/` และ migration `0000`/`0001`; งานใน `modules/sla/` ต้องใช้ Plan Mode (CLAUDE.md)
- ไฟล์ `TicketListPage.tsx` มีการ stage ไว้ก่อนเริ่มงาน (แก้ thead) ตรวจ `git status` ก่อน commit
- `npm run shot` ใน Git Bash ต้องใส่ `MSYS_NO_PATHCONV=1` ไม่เช่นนั้น path `/tickets` ถูกแปลงเพี้ยน
- Playwright ไม่มี Chromium ของตัวเอง ใช้ Chrome/Edge ในเครื่องแทน
- ข้อความ Error ของ Dialog แสดงชื่อ field อังกฤษปน (เช่น `customerId:`) ตามที่ API ส่งมา อาจปรับให้สวยขึ้น
- สำรองไฟล์ไว้ที่ `C:\dev\novadesk-backup\` (โค้ดก่อนแก้ และฐานข้อมูลเดิม)
