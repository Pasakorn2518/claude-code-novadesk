import type { z } from 'zod'
import { invalidJson, validationError } from './errors'

/** ตรวจข้อมูลด้วย Zod ถ้าไม่ผ่านจะโยน AppError 400 VALIDATION_ERROR */
export const parseOrThrow = <T extends z.ZodType>(schema: T, data: unknown): z.infer<T> => {
  const result = schema.safeParse(data)
  if (!result.success) throw validationError(result.error)
  return result.data
}

/** อ่าน Body เป็น JSON ถ้าอ่านไม่ได้จะโยน AppError 400 INVALID_JSON */
export const readJson = async (req: { json: () => Promise<unknown> }): Promise<unknown> => {
  try {
    return await req.json()
  } catch {
    throw invalidJson()
  }
}
