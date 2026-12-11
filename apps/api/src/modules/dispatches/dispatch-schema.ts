import { z } from 'zod'

// สถานะที่ตั้งผ่าน PATCH ได้ (assigned ตั้งได้จาก POST เท่านั้น)
export const PATCHABLE_DISPATCH_STATUSES = ['en_route', 'onsite', 'done'] as const

export const dispatchIdParam = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/, 'หมายเลขการส่งช่างต้องเป็นจำนวนเต็มบวก')
    .transform(Number)
})

export const createDispatchInput = z.object(
  {
    engineerId: z.string({ message: 'ต้องเลือกช่าง' }).min(1, 'ต้องเลือกช่าง')
  },
  { message: 'ข้อมูลที่ส่งมาต้องเป็นออบเจ็กต์ ตรวจรูปแบบข้อมูลอีกครั้ง' }
)
export type CreateDispatchInput = z.infer<typeof createDispatchInput>

export const updateDispatchInput = z.object(
  {
    status: z.enum(PATCHABLE_DISPATCH_STATUSES, {
      message: 'สถานะต้องเป็น en_route, onsite หรือ done'
    })
  },
  { message: 'ข้อมูลที่ส่งมาต้องเป็นออบเจ็กต์ ตรวจรูปแบบข้อมูลอีกครั้ง' }
)
export type UpdateDispatchInput = z.infer<typeof updateDispatchInput>
