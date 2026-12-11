import type { CSSProperties } from 'react'
import type { SlaState } from '../lib/api'

type Props = {
  state: SlaState
  usedPercent: number
  label: string
  target: string
  /** false: ข้อความซ้ายเป็นตัวธรรมดา (ใช้ในแผง SLA ที่หัวข้อด้านบนบอกสถานะแล้ว) */
  emphasis?: boolean
}

// SLA Fuse: แถบสัดส่วนเวลาที่ใช้ไปของขั้นถัดไป พร้อมข้อความกำกับเสมอ (ดู design.md หัวข้อ 4)
export const SlaFuse = ({ state, usedPercent, label, target, emphasis = true }: Props) => (
  <div className="fuse" data-state={state} style={{ '--used': usedPercent } as CSSProperties}>
    <div className="fuse-track">
      <div className="fuse-fill" />
    </div>
    <div className="fuse-label">
      {emphasis ? <strong>{label}</strong> : <span>{label}</span>}
      <span>{target}</span>
    </div>
  </div>
)
