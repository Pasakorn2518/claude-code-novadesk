import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  getJson,
  postJson,
  type Contract,
  type Customer,
  type TicketChannel,
  type TicketListItem
} from '../lib/api'

const CHANNELS: { value: TicketChannel; label: string }[] = [
  { value: 'phone', label: 'โทรศัพท์' },
  { value: 'email', label: 'อีเมล' },
  { value: 'line', label: 'LINE' },
  { value: 'portal', label: 'พอร์ทัลลูกค้า' }
]

const PRIORITIES = [
  { value: 1, label: 'P1 วิกฤต' },
  { value: 2, label: 'P2 สูง' },
  { value: 3, label: 'P3 ปานกลาง' },
  { value: 4, label: 'P4 คำขอบริการ' }
]

const THAI_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.'
]

// YYYY-MM-DD → "30 ก.ย. 2569"
const thaiDate = (value: string) => {
  const [year, month, day] = value.split('-').map(Number)
  return `${day} ${THAI_MONTHS[(month ?? 1) - 1]} ${(year ?? 0) + 543}`
}

const TIER_NAMES = { premium: 'Premium', standard: 'Standard', basic: 'Basic' } as const

const control =
  'w-full rounded-sm border border-line-strong bg-surface px-3 py-1.5 disabled:bg-paper disabled:text-ink-3'

type Props = {
  open: boolean
  customers: Customer[]
  onClose: () => void
  onCreated: (code: string) => void
}

export const NewTicketDialog = ({ open, customers, onClose, onCreated }: Props) => {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby="new-ticket-title"
      onClose={onClose}
      className="m-auto w-full max-w-[520px] rounded-md border border-line bg-surface p-0 text-ink backdrop:bg-ink/40"
    >
      {open && <NewTicketForm customers={customers} onClose={onClose} onCreated={onCreated} />}
    </dialog>
  )
}

const NewTicketForm = ({ customers, onClose, onCreated }: Omit<Props, 'open'>) => {
  const [customerId, setCustomerId] = useState('')
  const [contractId, setContractId] = useState('')
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState('')
  const [channel, setChannel] = useState('')
  const [requiresOnsite, setRequiresOnsite] = useState(false)
  const [contracts, setContracts] = useState<Contract[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  // โหลดสัญญาของลูกค้าที่เลือก (ให้ API เป็นผู้ตัดสินว่าสัญญาไหนใช้ได้)
  useEffect(() => {
    if (!customerId) return
    const controller = new AbortController()
    getJson<{ items: Contract[] }>(`/api/contracts?customerId=${customerId}`, controller.signal)
      .then((data) => setContracts(data.items))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'โหลดสัญญาไม่สำเร็จ ลองเลือกลูกค้าอีกครั้ง')
      })
    return () => controller.abort()
  }, [customerId])

  const changeCustomer = (value: string) => {
    setCustomerId(value)
    setContractId('')
    setContracts([])
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    setError(null)
    try {
      const created = await postJson<TicketListItem>('/api/tickets', {
        customerId,
        contractId,
        title,
        priority: priority ? Number(priority) : undefined,
        channel: channel || undefined,
        requiresOnsite
      })
      onCreated(created.code)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} className="grid gap-4 p-6">
      <h2 id="new-ticket-title" className="text-xl font-semibold">
        รับแจ้งเหตุ
      </h2>

      <label className="grid gap-1">
        <span className="text-sm font-medium">ลูกค้า</span>
        <select
          value={customerId}
          onChange={(e) => changeCustomer(e.target.value)}
          className={control}
        >
          <option value="">เลือกลูกค้า</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.name}
            </option>
          ))}
        </select>
      </label>

      <label className="grid gap-1">
        <span className="text-sm font-medium">สัญญา</span>
        <select
          value={contractId}
          onChange={(e) => setContractId(e.target.value)}
          disabled={!customerId}
          className={control}
        >
          <option value="">{customerId ? 'เลือกสัญญา' : 'เลือกลูกค้าก่อน'}</option>
          {contracts.map((contract) => (
            <option key={contract.id} value={contract.id}>
              {contract.number} · {TIER_NAMES[contract.tier]} · สิ้นสุด {thaiDate(contract.endDate)}
            </option>
          ))}
        </select>
      </label>

      <label className="grid gap-1">
        <span className="text-sm font-medium">เรื่อง</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={control} />
      </label>

      <div className="grid grid-cols-2 gap-4">
        <label className="grid gap-1">
          <span className="text-sm font-medium">ระดับความสำคัญ</span>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className={control}
          >
            <option value="">เลือกระดับ</option>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-sm font-medium">ช่องทางที่ลูกค้าแจ้ง</span>
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className={control}>
            <option value="">เลือกช่องทาง</option>
            {CHANNELS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={requiresOnsite}
          onChange={(e) => setRequiresOnsite(e.target.checked)}
          className="size-4 accent-brand"
        />
        ต้องไปหน้างาน
      </label>

      {error && (
        <p role="alert" className="rounded-sm border border-line-strong bg-paper px-3 py-2 text-sm">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-sm border border-line-strong bg-surface px-3.5 py-1.5 hover:bg-paper"
        >
          ยกเลิก
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-sm border border-brand bg-brand px-3.5 py-1.5 font-medium text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {saving ? 'กำลังบันทึก...' : 'บันทึก'}
        </button>
      </div>
    </form>
  )
}
