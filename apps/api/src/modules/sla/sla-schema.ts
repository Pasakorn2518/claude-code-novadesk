import { z } from 'zod'

export const breachesQuery = z.object({
  days: z.coerce
    .number({ error: 'จำนวนวันต้องเป็นตัวเลข' })
    .int('จำนวนวันต้องเป็นจำนวนเต็ม')
    .min(1, 'จำนวนวันต้องอย่างน้อย 1 วัน')
    .max(366, 'ดูย้อนหลังได้ไม่เกิน 366 วัน')
    .default(30)
})

export const alertRuleIdParam = z.object({
  id: z.string().min(1, 'ต้องระบุรหัสกฎการแจ้งเตือน')
})

export const updateAlertRuleInput = z.object({
  enabled: z.boolean({ error: 'ต้องระบุ enabled เป็น true หรือ false' })
})

export type BreachesQuery = z.infer<typeof breachesQuery>
