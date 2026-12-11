import { sql } from 'drizzle-orm'
import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

// ข้อมูลทั้งหมดของ NovaDesk เป็นข้อมูลสมมติ
// เวลาเก็บเป็นข้อความ ISO 8601 แบบ UTC เช่น 2026-12-03T05:45:00.000Z
// วันที่ (ไม่มีเวลา) เก็บเป็น YYYY-MM-DD

export const CONTRACT_TIERS = ['premium', 'standard', 'basic'] as const
export type ContractTier = (typeof CONTRACT_TIERS)[number]

export const TICKET_STATUSES = [
  'new',
  'acknowledged',
  'in_progress',
  'en_route',
  'waiting_customer',
  'resolved'
] as const
export type TicketStatus = (typeof TICKET_STATUSES)[number]

// ช่องทางที่ลูกค้าแจ้งเหตุ (Ticket เก่าก่อนมีคอลัมน์นี้เป็นค่าว่าง)
export const TICKET_CHANNELS = ['phone', 'email', 'line', 'portal'] as const
export type TicketChannel = (typeof TICKET_CHANNELS)[number]

export const ENGINEER_TEAMS = ['network', 'server', 'onsite'] as const
export type EngineerTeam = (typeof ENGINEER_TEAMS)[number]

// available = ว่าง, busy = ทำงานอื่นอยู่, en_route = กำลังเดินทาง, onsite = อยู่ที่หน้างาน, off = ไม่ได้เข้างาน
export const ENGINEER_STATUSES = ['available', 'busy', 'en_route', 'onsite', 'off'] as const
export type EngineerStatus = (typeof ENGINEER_STATUSES)[number]

export const TICKET_EVENT_KINDS = ['customer_message', 'reply', 'internal_note', 'system'] as const
export type TicketEventKind = (typeof TICKET_EVENT_KINDS)[number]

export const customers = sqliteTable('customers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  contactName: text('contact_name').notNull(),
  contactPhone: text('contact_phone').notNull()
})

export const contracts = sqliteTable(
  'contracts',
  {
    id: text('id').primaryKey(),
    number: text('number').notNull().unique(),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id),
    tier: text('tier', { enum: CONTRACT_TIERS }).notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull()
  },
  (table) => [index('contracts_customer_idx').on(table.customerId)]
)

export const sites = sqliteTable('sites', {
  id: text('id').primaryKey(),
  customerId: text('customer_id')
    .notNull()
    .references(() => customers.id),
  name: text('name').notNull(),
  address: text('address').notNull(),
  lat: real('lat').notNull(),
  lng: real('lng').notNull()
})

export const engineers = sqliteTable('engineers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  initials: text('initials').notNull(),
  team: text('team', { enum: ENGINEER_TEAMS }).notNull(),
  status: text('status', { enum: ENGINEER_STATUSES }).notNull(),
  // ตำแหน่งล่าสุดของช่าง
  lat: real('lat').notNull(),
  lng: real('lng').notNull(),
  // หน้างานที่ช่างกำลังเดินทางไปหรืออยู่ (ถ้ามี)
  currentSiteId: text('current_site_id').references(() => sites.id)
})

export const tickets = sqliteTable(
  'tickets',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    code: text('code').notNull().unique(),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id),
    contractId: text('contract_id')
      .notNull()
      .references(() => contracts.id),
    siteId: text('site_id').references(() => sites.id),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    priority: integer('priority').notNull(),
    status: text('status', { enum: TICKET_STATUSES }).notNull().default('new'),
    channel: text('channel', { enum: TICKET_CHANNELS }),
    requiresOnsite: integer('requires_onsite', { mode: 'boolean' }).notNull().default(false),
    engineerId: text('engineer_id').references(() => engineers.id),
    // เหตุผลที่หยุดนับ SLA เมื่อสถานะเป็น waiting_customer เช่น "รออนุมัติ Downtime"
    pausedReason: text('paused_reason'),
    reportedAt: text('reported_at').notNull(),
    acknowledgedAt: text('acknowledged_at'),
    onsiteAt: text('onsite_at'),
    resolvedAt: text('resolved_at'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`)
  },
  (table) => [
    index('tickets_customer_idx').on(table.customerId),
    index('tickets_status_idx').on(table.status)
  ]
)

export const ticketEvents = sqliteTable(
  'ticket_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    ticketId: integer('ticket_id')
      .notNull()
      .references(() => tickets.id),
    kind: text('kind', { enum: TICKET_EVENT_KINDS }).notNull(),
    author: text('author').notNull(),
    body: text('body').notNull(),
    createdAt: text('created_at').notNull()
  },
  (table) => [index('ticket_events_ticket_idx').on(table.ticketId)]
)

// assigned = ส่งแล้ว, en_route = กำลังเดินทาง, onsite = ถึงหน้างานแล้ว, done = เสร็จสิ้น
export const DISPATCH_STATUSES = ['assigned', 'en_route', 'onsite', 'done'] as const
export type DispatchStatus = (typeof DISPATCH_STATUSES)[number]

// การส่งช่างไปหน้างาน ส่งที่ยังไม่จบ (status <> 'done') ได้ครั้งละ 1 รายการต่อ Ticket
export const dispatches = sqliteTable(
  'dispatches',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    ticketId: integer('ticket_id')
      .notNull()
      .references(() => tickets.id),
    engineerId: text('engineer_id')
      .notNull()
      .references(() => engineers.id),
    status: text('status', { enum: DISPATCH_STATUSES }).notNull().default('assigned'),
    // ETA (นาที) ณ ตอนส่งช่าง
    etaMinutes: integer('eta_minutes').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [
    index('dispatches_ticket_idx').on(table.ticketId, table.status),
    uniqueIndex('dispatches_one_active_per_ticket')
      .on(table.ticketId)
      .where(sql`${table.status} <> 'done'`)
  ]
)

// วันหยุดที่ไม่นับเป็นวันทำการ (ใช้กับสัญญา Standard และ Basic)
export const holidays = sqliteTable('holidays', {
  date: text('date').primaryKey(),
  name: text('name').notNull()
})

export type Customer = typeof customers.$inferSelect
export type Contract = typeof contracts.$inferSelect
export type Site = typeof sites.$inferSelect
export type Engineer = typeof engineers.$inferSelect
export type Ticket = typeof tickets.$inferSelect
export type NewTicket = typeof tickets.$inferInsert
export type TicketEvent = typeof ticketEvents.$inferSelect
export type Dispatch = typeof dispatches.$inferSelect
export type Holiday = typeof holidays.$inferSelect
