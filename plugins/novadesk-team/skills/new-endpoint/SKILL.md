---
name: new-endpoint
description: มาตรฐานการสร้างหรือแก้ API Endpoint ของ NovaDesk (Hono + Zod + Drizzle + Vitest) ใช้ทุกครั้งที่เพิ่มหรือแก้ Route ใน apps/api
argument-hint: "<METHOD> <path> <คำอธิบาย>"
allowed-tools: Read Grep Glob Edit Write Bash(npm test *) Bash(npm run typecheck)
---

# สร้าง Endpoint ตามมาตรฐาน NovaDesk

งานที่ได้รับ: $ARGUMENTS

## ขั้นตอน (ทำตามลำดับ ห้ามข้าม)
1. หาโมดูลที่เกี่ยวข้องใน apps/api/src/modules/ ถ้าไม่มีให้สร้างโฟลเดอร์ใหม่ที่มี
   <ชื่อ>-routes.ts, <ชื่อ>-service.ts, <ชื่อ>-schema.ts, <ชื่อ>.test.ts
2. เขียนเทสต์ใน <ชื่อ>.test.ts ก่อน ครอบคลุมอย่างน้อย: สำเร็จ, ข้อมูลไม่ถูกต้อง (400),
   ไม่พบข้อมูล (404) และกฎทางธุรกิจที่ละเมิด (409 หรือ 422) แล้วรันให้เห็นว่าล้มเหลว
3. Schema ขาเข้าเขียนด้วย Zod ใน <ชื่อ>-schema.ts และใช้ซ้ำทั้ง Route และ Type
4. Route บาง: ตรวจ Input แล้วเรียก Service เท่านั้น Logic ทั้งหมดอยู่ใน Service
5. Service รับ db ผ่านพารามิเตอร์ (Dependency Injection) เพื่อให้เทสต์ใช้ฐานข้อมูล in-memory ได้
6. ผูก Route ใน apps/api/src/app.ts
7. รัน npm test -w apps/api และ npm run typecheck ให้ผ่าน

## รูปแบบที่บังคับ
- Error ตอบเป็น { error: { code, message } } ข้อความ message เป็นภาษาไทย บอกว่าเกิดอะไรขึ้นและต้องทำอะไรต่อ
- code เป็น UPPER_SNAKE_CASE เช่น CONTRACT_EXPIRED, DISPATCH_ALREADY_ACTIVE
- สถานะ HTTP: 201 สร้างสำเร็จ, 400 Input ผิด, 404 ไม่พบ, 409 สถานะขัดแย้ง, 422 ละเมิดกฎธุรกิจ
- เวลาในฐานข้อมูลเก็บเป็น ISO 8601 UTC
- ไม่ใช้ Semicolon ไม่ใช้ any

## ตัวอย่าง
ดู [reference/route-example.md](reference/route-example.md) เป็นต้นแบบของ Route, Schema และเทสต์

## ห้ามทำ
- ห้ามแก้ Migration เดิม ถ้าต้องเปลี่ยน Schema ให้แก้ schema.ts แล้วบอกผู้ใช้ให้รัน npm run db:generate
- ห้ามเพิ่ม Package ใหม่