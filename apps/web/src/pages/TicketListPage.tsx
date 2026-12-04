import { useEffect, useMemo, useRef, useState } from 'react'
import { FilterRow, TopBar } from '../components/TicketFilters'
import { NewTicketDialog } from '../components/NewTicketDialog'
import { TicketTable } from '../components/TicketTable'
import { getJson, type Customer, type TicketListItem } from '../lib/api'

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: TicketListItem[] }

const SEARCH_DELAY_MS = 300

// พิมพ์ในช่องอื่นอยู่ ไม่ต้องแย่งโฟกัสเมื่อกด /
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

export const TicketListPage = () => {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [tier, setTier] = useState('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [created, setCreated] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const controller = new AbortController()
    getJson<{ items: Customer[] }>('/api/customers', controller.signal)
      .then((data) => setCustomers(data.items))
      .catch(() => undefined) // ตัวกรองลูกค้าว่างไว้ รายการหลักยังใช้ได้
    return () => controller.abort()
  }, [])

  // โหลดรายการใหม่เมื่อคำค้น ตัวกรอง หรือมี Ticket ใหม่ และยกเลิกคำขอเก่าที่ยังค้างอยู่
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams()
    if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim())
    if (customerId) params.set('customerId', customerId)
    if (tier) params.set('tier', tier)
    getJson<{ items: TicketListItem[] }>(`/api/tickets?${params}`, controller.signal)
      .then((data) => setState({ kind: 'ready', items: data.items }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const message = error instanceof Error ? error.message : 'โหลดรายการ Ticket ไม่สำเร็จ'
        setState({ kind: 'error', message })
      })
    return () => controller.abort()
  }, [debouncedSearch, customerId, tier, reloadKey])

  // กด / เพื่อโฟกัสช่องค้นหา (ยกเว้นพิมพ์ในช่องอื่น กดร่วมกับ Ctrl/Alt/Meta หรือเปิด Dialog อยู่)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey) return
      if (dialogOpen || isTyping(event.target)) return
      event.preventDefault()
      searchRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dialogOpen])

  useEffect(() => {
    if (!created) return
    const timer = setTimeout(() => setCreated(null), 6000)
    return () => clearTimeout(timer)
  }, [created])

  const summary = useMemo(() => {
    if (state.kind !== 'ready') return 'Ticket ที่ยังไม่ปิด'
    const customerCount = new Set(state.items.map((t) => t.customer.id)).size
    const contractCount = new Set(state.items.map((t) => t.contract.id)).size
    return `Ticket ที่ยังไม่ปิด ${state.items.length} รายการ จากลูกค้า ${customerCount} สัญญา ${contractCount} เรียงตามเวลาที่เหลือของ SLA ขั้นถัดไป`
  }, [state])

  return (
    <>
      <TopBar
        value={search}
        onChange={setSearch}
        onNewTicket={() => setDialogOpen(true)}
        inputRef={searchRef}
      />

      <section className="px-8 pt-6 pb-8">
        <header className="mb-4">
          <h1 className="text-xl font-semibold">คิวงาน</h1>
          <p className="mt-0.5 text-sm text-ink-2">{summary}</p>
        </header>

        {created && (
          <p
            role="status"
            className="mb-3 rounded-sm border border-line-strong bg-surface px-3 py-2"
          >
            รับแจ้งเหตุแล้ว {created}
          </p>
        )}

        <FilterRow
          customers={customers}
          customerId={customerId}
          tier={tier}
          onCustomerChange={setCustomerId}
          onTierChange={setTier}
        />

        {state.kind === 'loading' && <p className="text-ink-2">กำลังโหลดรายการ Ticket...</p>}

        {state.kind === 'error' && (
          <p role="alert" className="rounded-md border border-line bg-surface px-4 py-3">
            {state.message}
          </p>
        )}

        {state.kind === 'ready' &&
          (state.items.length === 0 ? (
            <p className="rounded-md border border-line bg-surface px-4 py-6 text-center text-ink-2">
              ไม่พบ Ticket ที่ตรงกับการค้นหา ลองคำค้นอื่นหรือล้างตัวกรอง
            </p>
          ) : (
            <TicketTable items={state.items} />
          ))}
      </section>

      <NewTicketDialog
        open={dialogOpen}
        customers={customers}
        onClose={() => setDialogOpen(false)}
        onCreated={(code) => {
          setDialogOpen(false)
          setCreated(code)
          setReloadKey((key) => key + 1)
        }}
      />
    </>
  )
}
