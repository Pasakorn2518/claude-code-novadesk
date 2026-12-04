import { Plus, Search } from 'lucide-react'
import type { RefObject } from 'react'
import type { ContractTier, Customer } from '../lib/api'

type TopBarProps = {
  value: string
  onChange: (value: string) => void
  onNewTicket: () => void
  inputRef: RefObject<HTMLInputElement | null>
}

// แถบบนเต็มความกว้าง: ช่องค้นหา (กด / เพื่อเริ่มพิมพ์) และปุ่มหลัก "รับแจ้งเหตุ"
export const TopBar = ({ value, onChange, onNewTicket, inputRef }: TopBarProps) => (
  <header className="flex items-center gap-4 border-b border-line bg-surface px-8 py-3">
    <div
      role="search"
      className="flex max-w-[480px] flex-1 items-center gap-2 rounded-sm border border-line-strong bg-paper px-3 py-1.5 focus-within:ring-3 focus-within:ring-brand/35"
    >
      <Search aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label="ค้นหา Ticket"
        aria-keyshortcuts="/"
        placeholder="ค้นหาเลข Ticket, เรื่อง, ลูกค้า หรือเลขสัญญา"
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-3 focus-visible:ring-0"
      />
      <kbd
        aria-hidden="true"
        className="rounded-sm border border-line-strong bg-surface px-1.5 text-xs text-ink-2"
      >
        /
      </kbd>
    </div>
    <button
      type="button"
      onClick={onNewTicket}
      className="inline-flex items-center gap-1.5 rounded-sm border border-brand bg-brand px-3.5 py-1.5 font-medium text-white hover:bg-brand-hover"
    >
      <Plus aria-hidden="true" className="size-4 shrink-0" />
      รับแจ้งเหตุ
    </button>
  </header>
)

const TIER_OPTIONS: { value: ContractTier; label: string }[] = [
  { value: 'premium', label: 'Premium' },
  { value: 'standard', label: 'Standard' },
  { value: 'basic', label: 'Basic' }
]

const select = 'rounded-sm border border-line-strong bg-surface px-2.5 py-1 text-sm hover:bg-paper'

type FilterRowProps = {
  customers: Customer[]
  customerId: string
  tier: string
  onCustomerChange: (value: string) => void
  onTierChange: (value: string) => void
}

// ตัวกรองลูกค้าและระดับสัญญา (ตัวกรองทีมและช่างอยู่นอกขอบเขตของรอบนี้)
export const FilterRow = ({
  customers,
  customerId,
  tier,
  onCustomerChange,
  onTierChange
}: FilterRowProps) => (
  <div className="mb-3 flex items-center gap-2">
    <label className="inline-flex items-center gap-1.5 text-sm">
      <span className="text-ink-2">ลูกค้า:</span>
      <select
        value={customerId}
        onChange={(event) => onCustomerChange(event.target.value)}
        className={select}
      >
        <option value="">ทั้งหมด</option>
        {customers.map((customer) => (
          <option key={customer.id} value={customer.id}>
            {customer.name}
          </option>
        ))}
      </select>
    </label>
    <label className="inline-flex items-center gap-1.5 text-sm">
      <span className="text-ink-2">ระดับสัญญา:</span>
      <select
        value={tier}
        onChange={(event) => onTierChange(event.target.value)}
        className={select}
      >
        <option value="">ทั้งหมด</option>
        {TIER_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
    <span className="ml-auto text-sm text-ink-2">เรียงตาม: เวลาที่เหลือของ SLA (น้อยไปมาก)</span>
  </div>
)
