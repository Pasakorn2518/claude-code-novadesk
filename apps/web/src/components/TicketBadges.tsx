import {
  Circle,
  CircleCheck,
  CircleDot,
  CirclePause,
  Truck,
  Wrench,
  type LucideIcon
} from 'lucide-react'
import type { ContractTier, TicketStatus } from '../lib/api'

// ระดับสัญญา: แยกด้วยกรอบ ไม่ใช้สี (ดู design.md หัวข้อ 4)
export const TierBadge = ({ tier, label }: { tier: ContractTier; label: string }) => {
  const variant = tier === 'premium' ? 'tier-premium' : tier === 'basic' ? 'tier-basic' : ''
  return <span className={`tier ${variant}`}>{label}</span>
}

// Priority: ขีด 4 ระดับพร้อมขีดว่าง
const PRIORITY_WORD = { 1: 'วิกฤต', 2: 'สูง', 3: 'ปานกลาง', 4: 'คำขอบริการ' } as const

export const PriorityBars = ({ level, showWord }: { level: 1 | 2 | 3 | 4; showWord?: boolean }) => (
  <span className="priority" data-level={level}>
    <i aria-hidden="true">
      <b />
      <b />
      <b />
      <b />
    </i>
    P{level}
    {showWord && ` ${PRIORITY_WORD[level]}`}
  </span>
)

const STATUS_ICONS: Record<TicketStatus, LucideIcon> = {
  new: Circle,
  acknowledged: CircleDot,
  in_progress: Wrench,
  en_route: Truck,
  waiting_customer: CirclePause,
  resolved: CircleCheck
}

// Status: ไอคอน Lucide คู่ข้อความ สถานะใหม่ใช้สีแบรนด์ สถานะอื่นใช้ text-ink-2
export const StatusLabel = ({ status, label }: { status: TicketStatus; label: string }) => {
  const Icon = STATUS_ICONS[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-sm ${status === 'new' ? 'text-brand' : 'text-ink-2'}`}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {label}
    </span>
  )
}
