import type { ContractTier } from '../../db/schema'

// กติกา SLA ตาม docs/design/design.md หัวข้อ 5 (แหล่งเดียวของเป้าหมายทั้งระบบ)

export type SlaStage = 'ack' | 'onsite' | 'resolve'

export const STAGE_NAMES: Record<SlaStage, string> = {
  ack: 'ตอบรับ',
  onsite: 'ถึงหน้างาน',
  resolve: 'แก้ไขเสร็จ'
}

/** เวลาทำการ 08:30-17:30 จันทร์-ศุกร์ ตามเวลาไทย (นาทีนับจากเที่ยงคืน) */
export const BUSINESS_OPEN_MINUTE = 8 * 60 + 30
export const BUSINESS_CLOSE_MINUTE = 17 * 60 + 30
/** 1 วันทำการ = 9 ชั่วโมงทำการ */
export const BUSINESS_DAY_MINUTES = BUSINESS_CLOSE_MINUTE - BUSINESS_OPEN_MINUTE

const HOUR = 60
const DAY = BUSINESS_DAY_MINUTES

export type StageTarget = {
  minutes: number
  /** true = นับเฉพาะเวลาทำการ (ข้ามนอกเวลา เสาร์-อาทิตย์ และวันหยุด) */
  business: boolean
}

const TARGETS: Record<ContractTier, Record<SlaStage, StageTarget>> = {
  premium: {
    ack: { minutes: 15, business: false },
    onsite: { minutes: 2 * HOUR, business: false },
    resolve: { minutes: 6 * HOUR, business: false }
  },
  standard: {
    ack: { minutes: 30, business: true },
    onsite: { minutes: 4 * HOUR, business: true },
    resolve: { minutes: 1 * DAY, business: true }
  },
  basic: {
    ack: { minutes: 2 * HOUR, business: true },
    onsite: { minutes: 1 * DAY, business: true },
    resolve: { minutes: 3 * DAY, business: true }
  }
}

/** คำขอบริการ (P4) ทุกสัญญา: แก้ไขเสร็จภายใน 3 วันทำการ ไม่มีขั้นถึงหน้างาน */
const SERVICE_REQUEST_RESOLVE: StageTarget = { minutes: 3 * DAY, business: true }

export const stageTarget = (tier: ContractTier, priority: number, stage: SlaStage): StageTarget =>
  priority === 4 && stage === 'resolve' ? SERVICE_REQUEST_RESOLVE : TARGETS[tier][stage]

/** ใกล้เกิน = เวลาที่เหลือไม่เกิน 25% ของ SLA ขั้นนั้น */
export const RISK_RATIO = 0.25
