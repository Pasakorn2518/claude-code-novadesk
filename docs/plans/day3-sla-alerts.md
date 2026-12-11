# Plan: SLA Engine + หน้า "SLA วันนี้" (feature/sla-alerts)

## Context
Day 3 ของ Workshop: แทน `legacy/sla.ts` (นับนาฬิกาปกติ ไม่รู้เวลาทำการ ใช้ `any`) ด้วย SLA Engine ที่ถูกต้องตาม design.md ข้อ 5 และทำหน้า `03-sla-dashboard` ตาม Mockup. ปิดวงจร Issue → Plan → Test → Code → Review → PR. ยังไม่มี Issue/branch/plan ของงานนี้ (Issue #1 ปิดแล้ว, PR #3 #4 ยังเปิดอยู่)

## ขั้นตอน
0. **Git/Issue (ทำจริงบน GitHub):** `gh issue create` (ภาษาไทย, มี AC) → `git switch -c feature/sla-alerts` จาก main. เก็บแผนนี้ที่ `docs/plans/day3-sla-alerts.md`
1. **Test ก่อน (design.md 9.5):** `apps/api/src/modules/sla/sla-engine.test.ts` ครอบ Premium/Standard/Basic: เวลาทำการ 08:30-17:30, 1 วันทำการ = 9 ชม., ข้ามเสาร์-อาทิตย์และ `holidays`, P4 = 3 วันทำการไม่มีขั้นถึงหน้างาน, หยุดนับ (waiting_customer), ใกล้เกิน ≤25%, เกิน ≤0, ข้อความเวลา ("เหลือ 1 ชม. 15 นาที", "เกิน 25 นาที", "ทำการ")
2. **Engine** `apps/api/src/modules/sla/` (ตามรูปแบบ `modules/customers/`: `sla-engine.ts` ฟังก์ชันบริสุทธิ์ + `sla-targets.ts` ตารางเป้าหมายที่เดียว + `sla-schema.ts` Zod + `sla-service.ts` + `sla-routes.ts`), TypeScript strict ไม่ใช้ `any`
3. **สลับ legacy:** `tickets/ticket-service.ts:6,190` เรียก engine ใหม่แทน `calcSla` (รูปแบบผลลัพธ์เดิมเพื่อไม่ให้ UI คิวงานพัง) แล้วลบ `legacy/sla.ts` + `legacy/sla.test.ts` เมื่อไม่มีผู้เรียก — **ต้องยืนยัน**: AGENTS.md ห้ามเพิ่มโค้ดใน legacy แต่ HANDOFF บอก "อย่าแก้" จึงเป็นการลบ/แทนที่ตามที่ legacy/sla.ts เขียนไว้เอง (Day 3 จะแทนที่)
4. **API:** `GET /api/sla/summary` (4 ช่อง: อัตราทำได้ 30 วัน vs เป้า 95%, เกินตอนนี้, จะเกินใน 1 ชม., หยุดนับ), `GET /api/sla/attention` (เรียงแบบคิวงาน), `GET /api/sla/breaches-by-customer?days=30`, `GET/PATCH /api/sla/alert-rules` (เปิดปิดรายกฎ)
5. **Migration ใหม่** (`npm run db:generate`, ไม่แก้ 0000-0002): ตาราง `alert_rules` + seed 4 กฎตาม Mockup. (อัตราทำได้ 30 วันคำนวณจาก Ticket ที่ resolved; ตรวจว่า seed มีข้อมูลพอ)
6. **Web:** route `/sla` + `SlaDashboardPage.tsx`, ใช้ `SlaFuse`, `TicketBadges` ที่มี, token จาก novadesk.css, ไอคอน lucide-react เท่านั้น, เมนู "SLA วันนี้" ใน `AppLayout`
7. **Verify:** `npm test`, `npm run typecheck`, lint; เปิดเบราว์เซอร์จริง (`MSYS_NO_PATHCONV=1 npm run shot -- /sla`) เทียบ `mockups/png/03-sla-dashboard.png` เซฟเป็น `docs/screenshots/day3-sla-dashboard.png`
8. **Checklist ทีม:** `/code-review high` → `/security-review` → code-reviewer แก้เฉพาะ "ต้องแก้ก่อน Merge" → อัปเดต `HANDOFF.md` + `/novadesk-team:handoff` (ถ้า plugin/agent ยังไม่มีบน main ให้แจ้งผู้ใช้ — อยู่ใน PR #4 ที่ยังไม่ merge)
9. **PR:** แสดงร่าง PR ภาษาไทยให้ดูก่อน (สรุป, การเปลี่ยนแปลงหลัก, ตารางเทสต์ SLA ย่อ, วิธีทดสอบพร้อมผลจริง, ภาพ, ความเสี่ยง: Migration ใหม่ + แทน legacy/sla.ts, `Closes #N`) → หลังอนุมัติ push + `gh pr create` → รอ CI/Claude Review, แก้, push → **ผู้ใช้กด Merge เอง**

## ความเสี่ยง/สิ่งที่ต้องถามระหว่างทาง
- Mockup ไม่ระบุที่เก็บ/พฤติกรรมของกฎแจ้งเตือนจริง (ส่ง LINE ฯลฯ): ทำเฉพาะเปิด/ปิดและเก็บสถานะ ไม่ส่งการแจ้งเตือนจริง (ข้อ 9.7 ห้ามคิดเอง); ปุ่ม "แก้ไขกฎ", "ออกรายงาน SLA ประจำเดือน" ไม่ระบุพฤติกรรม → แสดงแต่ยังไม่ทำงาน และบอกผู้ใช้
- สร้าง Branch จาก main ที่ไม่มี PR #3/#4 → เมนู/ส่งช่างอาจต่างจาก Mockup เล็กน้อย
- ห้ามติดตั้ง Package ใหม่โดยไม่ถาม; ห้ามแตะ `.env`
