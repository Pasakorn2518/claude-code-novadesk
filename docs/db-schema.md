# NovaDesk DB Schema: tickets, engineers, sites, contracts

สำรวจผ่าน dbhub (SQLite, อ่านอย่างเดียว) เมื่อ 2026-12-11 ข้อมูลทั้งหมดเป็นข้อมูลสมมติ
ความหมายของคอลัมน์ที่ไม่ชัดจากชื่อเป็นการอนุมานจากชื่อและ FK ยังไม่ได้ตรวจค่าจริงในตาราง

## ความสัมพันธ์

- `contracts.customer_id` → `customers.id`
- `sites.customer_id` → `customers.id`
- `engineers.current_site_id` → `sites.id`
- `tickets.customer_id` → `customers.id`
- `tickets.contract_id` → `contracts.id`
- `tickets.site_id` → `sites.id`
- `tickets.engineer_id` → `engineers.id`

## contracts

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| id (PK) | TEXT | รหัสสัญญา |
| number | TEXT | เลขสัญญา MA เช่น MA-2568-031 |
| customer_id (FK) | TEXT | ลูกค้าเจ้าของสัญญา |
| tier | TEXT | ระดับสัญญา (Premium, Standard, Basic) |
| start_date | TEXT | วันเริ่มสัญญา |
| end_date | TEXT | วันสิ้นสุดสัญญา |

## sites

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| id (PK) | TEXT | รหัสหน้างาน |
| customer_id (FK) | TEXT | ลูกค้าเจ้าของหน้างาน |
| name | TEXT | ชื่อหน้างาน |
| address | TEXT | ที่อยู่ |
| lat, lng | REAL | พิกัด ใช้คำนวณเวลาเดินทางของช่าง |

## engineers

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| id (PK) | TEXT | รหัสช่าง |
| name | TEXT | ชื่อช่าง |
| initials | TEXT | อักษรย่อสำหรับ Avatar |
| team | TEXT | ทีม (network, server, onsite) |
| status | TEXT | สถานะช่าง (available, en_route, onsite, busy, off) |
| lat, lng | REAL | ตำแหน่งปัจจุบันของช่าง |
| current_site_id (FK), null ได้ | TEXT | หน้างานที่ช่างอยู่ตอนนี้ |

## tickets

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| id (PK) | INTEGER | รหัสภายใน |
| code | TEXT | เลข Ticket ที่แสดงบนหน้าจอ |
| customer_id (FK) | TEXT | ลูกค้าผู้แจ้ง |
| contract_id (FK) | TEXT | สัญญาที่ใช้คำนวณ SLA |
| site_id (FK), null ได้ | TEXT | หน้างาน |
| title | TEXT | เรื่อง |
| description | TEXT | รายละเอียด (ค่าเริ่มต้น `''`) |
| priority | INTEGER | ความสำคัญ P1-P4 |
| status | TEXT | สถานะ (ค่าเริ่มต้น `'new'`) |
| requires_onsite | INTEGER | ต้องไปหน้างานหรือไม่ (0 หรือ 1) |
| engineer_id (FK), null ได้ | TEXT | ช่างที่ได้รับมอบหมาย |
| paused_reason, null ได้ | TEXT | เหตุผลที่หยุดนับ SLA (รอลูกค้า) |
| reported_at | TEXT | เวลารับแจ้ง ใช้เป็นจุดเริ่มนับ SLA |
| acknowledged_at, null ได้ | TEXT | เวลาตอบรับ |
| onsite_at, null ได้ | TEXT | เวลาถึงหน้างาน |
| resolved_at, null ได้ | TEXT | เวลาแก้ไขเสร็จ |
| created_at | TEXT | เวลาสร้างแถว (ค่าเริ่มต้นคือเวลาปัจจุบัน) |
| channel, null ได้ | TEXT | ช่องทางแจ้ง |

## จำนวนช่างแยกตามทีมและสถานะ

| ทีม | available | en_route | onsite | busy | off | รวม |
|---|---|---|---|---|---|---|
| network | 2 | 1 | 1 | – | – | 4 |
| onsite | 1 | 1 | – | – | 1 | 3 |
| server | – | – | – | 2 | 1 | 3 |
| **รวม** | 3 | 2 | 1 | 2 | 2 | **10** |

## ข้อสังเกต

- ทีม server ไม่มีช่างว่าง (`available`) เลย ถ้าส่งช่างให้ Ticket ของทีมนี้ จะไม่มีตัวเลือกที่ว่าง
- `tickets.customer_id` เก็บซ้ำกับ `contract_id` และ `site_id` เพราะทั้งสองมี `customer_id` อยู่แล้ว ข้อมูลอาจไม่ตรงกันได้
