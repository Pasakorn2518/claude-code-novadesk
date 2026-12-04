import type { CSSProperties } from 'react'
import type { SlaState } from '../lib/api'

type Props = { state: SlaState; usedPercent: number; label: string; target: string }

// SLA Fuse: แถบสัดส่วนเวลาที่ใช้ไปของขั้นถัดไป พร้อมข้อความกำกับเสมอ (ดู design.md หัวข้อ 4)
export const SlaFuse = ({ state, usedPercent, label, target }: Props) => (
  <div className="fuse" data-state={state} style={{ '--used': usedPercent } as CSSProperties}>
    <div className="fuse-track">
      <div className="fuse-fill" />
    </div>
    <div className="fuse-label">
      <strong>{label}</strong>
      <span>{target}</span>
    </div>
  </div>
)
