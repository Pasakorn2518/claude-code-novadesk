import { z } from 'zod'
import { TICKET_CHANNELS, TICKET_STATUSES, CONTRACT_TIERS } from '../../db/schema'

export const ticketCodeParam = z.object({
  code: z.string().regex(/^ND-\d+$/, 'เลข Ticket ต้องอยู่ในรูปแบบ ND-1234')
})

// ข้อความ Error ของแต่ละช่อง: บอกว่าผิดอะไรและต้องทำอะไรต่อ (ใช้ทั้งกรณีไม่ส่ง ผิดชนิด และผิดเงื่อนไข)
const MSG = {
  body: 'ข้อมูลที่ส่งมาต้องเป็นออบเจ็กต์ ตรวจรูปแบบข้อมูลอีกครั้ง',
  customer: 'ต้องเลือกลูกค้า',
  contract: 'ต้องเลือกสัญญา',
  site: 'หน้างานต้องเป็นรหัสหน้างานที่ถูกต้อง',
  title: 'ต้องระบุเรื่อง',
  titleMax: 'เรื่องยาวเกิน 200 ตัวอักษร ย่อให้สั้นลง',
  description: 'รายละเอียดต้องเป็นข้อความไม่เกิน 5000 ตัวอักษร',
  priority: 'ต้องเลือกระดับความสำคัญ',
  priorityInt: 'ระดับความสำคัญต้องเป็นจำนวนเต็ม 1 ถึง 4',
  priorityRange: 'ระดับความสำคัญต้องเป็น 1 ถึง 4',
  channel: 'ต้องเลือกช่องทางที่ลูกค้าแจ้ง (โทรศัพท์ อีเมล LINE หรือพอร์ทัล)',
  onsite: 'ต้องไปหน้างานต้องเป็นใช่หรือไม่ใช่'
}

export const createTicketInput = z.object(
  {
    customerId: z.string({ error: MSG.customer }).min(1, MSG.customer),
    contractId: z.string({ error: MSG.contract }).min(1, MSG.contract),
    siteId: z.string({ error: MSG.site }).min(1, MSG.site).optional(),
    title: z.string({ error: MSG.title }).trim().min(1, MSG.title).max(200, MSG.titleMax),
    description: z.string({ error: MSG.description }).max(5000, MSG.description).optional(),
    priority: z
      .number({ error: MSG.priority })
      .int(MSG.priorityInt)
      .min(1, MSG.priorityRange)
      .max(4, MSG.priorityRange),
    channel: z.enum(TICKET_CHANNELS, { error: MSG.channel }),
    requiresOnsite: z.boolean({ error: MSG.onsite }).default(false)
  },
  { error: MSG.body }
)

export type CreateTicketInput = z.infer<typeof createTicketInput>

// ค่าว่างหรือมีแต่ช่องว่างถือว่าไม่ส่ง
const optionalText = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema.optional()
  )

export const listTicketsQuery = z.object({
  q: z
    .string()
    .optional()
    .transform((value) => value?.trim() || undefined),
  status: optionalText(
    z.enum(TICKET_STATUSES, { error: `สถานะไม่ถูกต้อง เลือกจาก ${TICKET_STATUSES.join(', ')}` })
  ),
  tier: optionalText(
    z.enum(CONTRACT_TIERS, { error: `ระดับสัญญาไม่ถูกต้อง เลือกจาก ${CONTRACT_TIERS.join(', ')}` })
  ),
  customerId: optionalText(z.string())
})

export type ListTicketsQuery = z.infer<typeof listTicketsQuery>
