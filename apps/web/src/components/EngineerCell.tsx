import { User } from 'lucide-react'
import type { TicketListItem } from '../lib/api'

// ช่าง: Avatar อักษรย่อ 2 ตัว ถ้ายังไม่มีช่างใช้วงเส้นประกับข้อความ
// (ยังไม่มีหน้าส่งช่าง จึงไม่ทำเป็นลิงก์ "ส่งช่าง" ตามข้อสมมติ 3 ของแผน)
export const EngineerCell = ({ engineer }: { engineer: TicketListItem['engineer'] }) =>
  engineer ? (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span
        aria-hidden="true"
        className="inline-grid size-6 shrink-0 place-items-center rounded-full bg-avatar text-2xs font-semibold text-ink"
      >
        {engineer.initials}
      </span>
      {engineer.name}
    </span>
  ) : (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-ink-2">
      <span
        aria-hidden="true"
        className="inline-grid size-6 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-ink-3 text-ink-3"
      >
        <User className="size-3.5" />
      </span>
      ยังไม่มีช่าง
    </span>
  )
