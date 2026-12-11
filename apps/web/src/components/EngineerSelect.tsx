import { ChevronDown, ChevronUp, User } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import type { EngineerSuggestion } from '../lib/api'
import { formatDuration } from '../lib/format'

const STATUS_TEXT: Record<EngineerSuggestion['status'], string> = {
  available: 'ว่าง',
  busy: 'ติดงานอื่น',
  en_route: 'กำลังไปงานอื่น',
  onsite: 'อยู่หน้างานอื่น'
}
const describe = (item: EngineerSuggestion): string =>
  item.sameCustomer
    ? 'อยู่หน้างานของลูกค้ารายนี้แล้ว'
    : `${STATUS_TEXT[item.status]} · ห่าง ${item.distanceKm} กม.`

const Avatar = ({ initials }: { initials: string }) => (
  <span
    aria-hidden="true"
    className="inline-grid size-[26px] shrink-0 place-items-center rounded-full bg-avatar text-2xs font-semibold text-ink"
  >
    {initials}
  </span>
)

type Props = {
  items: EngineerSuggestion[]
  selectedId: string | null
  onSelect: (id: string) => void
  disabled?: boolean
  /** ช่างที่รับผิดชอบอยู่แล้ว แสดงในช่องเมื่อยังไม่ได้เลือกคนใหม่ */
  current?: { name: string; initials: string } | null
}

/** ตัวเลือกช่าง: combobox + listbox รองรับลูกศรขึ้นลง, Enter เพื่อเลือก, Esc เพื่อปิด (design.md หัวข้อ 8) */
export const EngineerSelect = ({ items, selectedId, onSelect, disabled, current }: Props) => {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listId = useId()
  const optionId = (index: number) => `${listId}-opt-${index}`
  const selected = items.find((item) => item.engineerId === selectedId) ?? null
  const shown = selected ?? current ?? null

  const openList = () => {
    const index = items.findIndex((item) => item.engineerId === selectedId)
    setActive(index >= 0 ? index : 0)
    setOpen(true)
  }
  const choose = (index: number) => {
    const item = items[index]
    if (item) onSelect(item.engineerId)
    setOpen(false)
    buttonRef.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (items.length === 0) return
    const last = items.length - 1
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        if (!open) openList()
        else setActive((index) => Math.min(index + 1, last))
        break
      case 'ArrowUp':
        event.preventDefault()
        if (!open) openList()
        else setActive((index) => Math.max(index - 1, 0))
        break
      case 'Home':
        if (open) {
          event.preventDefault()
          setActive(0)
        }
        break
      case 'End':
        if (open) {
          event.preventDefault()
          setActive(last)
        }
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        if (open) choose(active)
        else openList()
        break
      case 'Escape':
        if (open) {
          event.preventDefault()
          setOpen(false)
        }
        break
      case 'Tab':
        setOpen(false)
        break
    }
  }

  const Chevron = open ? ChevronUp : ChevronDown

  return (
    <div>
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-label="ช่างผู้รับผิดชอบ"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? optionId(active) : undefined}
        disabled={disabled || items.length === 0}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        className={`flex w-full items-center justify-between rounded-sm border bg-surface px-2.5 py-1 text-left disabled:text-ink-2 ${open ? 'border-brand ring-3 ring-brand/35' : 'border-line-strong'}`}
      >
        <span className="inline-flex items-center gap-2">
          {shown ? (
            <Avatar initials={shown.initials} />
          ) : (
            <span
              aria-hidden="true"
              className="inline-grid size-[26px] shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-line-strong text-ink-3"
            >
              <User className="size-3.5" />
            </span>
          )}
          {shown ? shown.name : 'ยังไม่มีช่าง'}
        </span>
        <Chevron aria-hidden="true" className="size-4 shrink-0 text-ink-2" />
      </button>

      {open && (
        <div className="mt-2 rounded-md border border-line-strong bg-surface">
          <div className="px-3 pt-2 text-xs text-ink-2">เรียงตามเวลาเดินทางถึงหน้างานโดยประมาณ</div>
          <ul
            id={listId}
            role="listbox"
            aria-label="เลือกช่าง"
            className="m-0 max-h-72 list-none overflow-y-auto p-1"
          >
            {items.map((item, index) => (
              <li
                key={item.engineerId}
                id={optionId(index)}
                role="option"
                aria-selected={item.engineerId === selectedId}
                // mousedown ก่อน blur ของปุ่ม ไม่งั้นรายการปิดก่อนรับคลิก
                onMouseDown={(event) => {
                  event.preventDefault()
                  choose(index)
                }}
                className={`grid cursor-pointer grid-cols-[26px_1fr_auto] items-center gap-2 rounded-sm px-2 py-1.5 ${index === active ? 'bg-brand-soft' : ''}`}
              >
                <Avatar initials={item.initials} />
                <span>
                  {item.name}
                  <small className="block text-xs leading-snug text-ink-2">{describe(item)}</small>
                </span>
                <span
                  className={`text-right text-sm leading-tight font-semibold ${item.fitsSla ? 'text-ink' : 'text-sla-breach'}`}
                >
                  {item.etaMinutes} นาที
                  <small
                    className={`block text-xs font-medium ${item.fitsSla ? 'text-ink-2' : 'text-sla-breach'}`}
                  >
                    {item.fitsSla ? 'ทัน SLA' : `ไม่ทัน ${formatDuration(item.lateByMinutes)}`}
                  </small>
                </span>
              </li>
            ))}
          </ul>
          <div className="border-t border-line px-3 py-2 text-xs text-ink-2">
            กด Enter เพื่อเลือก, Esc เพื่อปิด
          </div>
        </div>
      )}
    </div>
  )
}
