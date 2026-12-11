# HANDOFF: Day 3 SLA Engine และหน้า SLA วันนี้ (Issue #5)

สาขา `feature/sla-alerts` commit แล้ว 1 รายการ ยังไม่ push แผนอยู่ที่ `docs/plans/day3-sla-alerts.md`

## ทำเสร็จ
- **SLA Engine** `apps/api/src/modules/sla/`: นับเวลาทำการ 08:30-17:30 ข้ามเสาร์-อาทิตย์และ `holidays`, 1 วันทำการ = 9 ชม., P4 = 3 วันทำการ, หยุดนับเมื่อรอลูกค้า, ใกล้เกิน ≤25% (เป้าหมายอยู่ที่เดียว `sla-targets.ts`)
- **API:** `GET /api/sla/summary`, `/attention`, `/breaches-by-customer?days=`, `/alert-rules` และ `PATCH /alert-rules/:id`
- **Migration 0003:** ตาราง `alert_rules` (seed 4 กฎใน `seedReference`)
- **คิวงานใช้ Engine ใหม่** ลบ `legacy/sla.ts` และ `legacy/sla.test.ts` แก้ `legacy/ticket-utils.ts` เฉพาะ import และพารามิเตอร์ `holidays`
- **UI:** `apps/web/src/pages/SlaDashboardPage.tsx` เส้นทาง `/sla` เมนู "SLA วันนี้" ภาพ `docs/screenshots/day3-sla-dashboard.png`
- ตรวจแล้ว: `npm test` 164 ผ่าน (Engine 51 กรณี), typecheck และ lint ผ่าน, ทดสอบหน้าจริงด้วย Playwright (สวิตช์ใช้ด้วย Space ได้และบันทึกลง DB), `/code-review high` และ `/security-review` (ไม่พบช่องโหว่)

## ยังค้าง / ต้องตัดสินใจ
- **เวลารอลูกค้ายังไม่ถูกหักออกเมื่อกลับมานับต่อ** (ผล code-review ข้อ "ต้องแก้") ต้องเพิ่มเวลาเริ่มหยุดนับ/สะสมเวลาหยุด (Migration + โค้ดเปลี่ยนสถานะ ซึ่งระบบยังไม่มี) ตอนนี้ขณะหยุดนับแสดงสถานะ "หยุดนับ" ถูกต้อง แต่พอกลับมานับจะรวมเวลาที่หยุดไปด้วย (พฤติกรรมเดียวกับ legacy) ช่อง "นานที่สุด" ของการ์ดหยุดนับยังไม่ทำเพราะไม่มีข้อมูลนี้
- ปุ่ม "สัญญา: ทั้งหมด", "ออกรายงาน SLA ประจำเดือน" แสดงแต่ปิดใช้งาน และไม่มีลิงก์ "แก้ไขกฎ" (Mockup ไม่ระบุพฤติกรรม); กฎแจ้งเตือนเก็บแค่สถานะเปิด/ปิด ยังไม่ส่ง LINE จริง
- หน้านี้ไม่มีแถบค้นหา/ปุ่ม "รับแจ้งเหตุ" ด้านบนตาม Mockup
- รายการเล็กจาก code-review (ยังไม่แก้): วันหยุดมีถึงปี 2027, "เกินนานที่สุด" เทียบหน่วยนาทีทำการกับนาฬิกาปกติปนกัน, `any` ใน `legacy/ticket-utils.ts`, ขอบเขต `>=` ต่างกันระหว่างขั้นที่เสร็จแล้วกับขั้นที่ค้าง, รีเฟรชอัตโนมัติอาจทับการสลับสวิตช์, ฐานที่ migrate อย่างเดียวจะไม่มี 4 กฎ, `w-[34px]` และ `rounded-xs` ผิดกติกา design.md ข้อ 9.2, คอมเมนต์เก่าใน `ticket-sla-display.test.ts`
- `/novadesk-team:handoff` และ `code-reviewer` ไม่มีบน `main` (น่าจะอยู่ใน PR #4) จึงเขียนไฟล์นี้เอง
- ภาพหน้าจอใช้ข้อมูล seed ที่นับถอยหลังจาก "ตอนนี้" ตัวเลขจึงไม่ตรง Mockup (เช่น ทำได้ตาม SLA 100% จาก seed)

## ข้อควรระวัง
- **ต้อง `npm run db:reset` และรีสตาร์ต API** หลังดึงสาขานี้ (Migration 0003) API ที่รันค้างไว้ก่อน reset จะถือไฟล์ DB เก่าและ `/api/sla/alert-rules` ตอบ 500
- Ticket Standard/Basic/P4 ลำดับคิวเปลี่ยนจากเดิม เพราะนับเวลาทำการแล้ว (เทสต์ P4 ปรับเป็น 1080 นาที = "เหลือ 2 วันทำการ")
- `npm run shot` ใน Git Bash ต้องใส่ `MSYS_NO_PATHCONV=1`; ตั้ง `SHOT_BASE_URL` ได้ถ้าใช้พอร์ตอื่น
