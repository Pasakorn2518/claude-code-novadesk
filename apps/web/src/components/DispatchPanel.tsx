import { Truck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getJson, postJson, type EngineerSuggestions, type TicketDetail } from '../lib/api'
import { firstName } from '../lib/format'
import { EngineerSelect } from './EngineerSelect'

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: EngineerSuggestions }

type Props = { ticket: TicketDetail; onDispatched: (engineerName: string) => void }

export const DispatchPanel = ({ ticket, onDispatched }: Props) => {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!ticket.requiresOnsite) return
    const controller = new AbortController()
    getJson<EngineerSuggestions>(
      `/api/tickets/${ticket.code}/engineer-suggestions`,
      controller.signal
    )
      .then((data) => setLoad({ kind: 'ready', data }))
      .catch((e: unknown) => {
        if (controller.signal.aborted) return
        setLoad({ kind: 'error', message: e instanceof Error ? e.message : 'โหลดรายชื่อช่างไม่สำเร็จ' })
      })
    return () => controller.abort()
  }, [ticket.code, ticket.requiresOnsite, reloadKey])

  const items = load.kind === 'ready' ? load.data.items : []
  const selected = items.find((item) => item.engineerId === selectedId) ?? null

  const send = async () => {
    if (!selected || sending) return
    setSending(true)
    setError(null)
    try {
      await postJson(`/api/tickets/${ticket.code}/dispatches`, { engineerId: selected.engineerId })
      setSelectedId(null)
      onDispatched(firstName(selected.name))
      setReloadKey((key) => key + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ส่งช่างไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      setSending(false)
    }
  }

  return (
    <section aria-labelledby="dispatch-title" className="rounded-md border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id="dispatch-title" className="text-base font-semibold">
          ส่งช่างไปหน้างาน
        </h2>
        {ticket.engineer && <span className="text-sm text-ink-2">{ticket.engineer.name}</span>}
      </div>
      <div className="p-4">
        {!ticket.requiresOnsite ? (
          <p className="text-ink-2">
            Ticket นี้ไม่ต้องไปหน้างาน แก้ไขจากระยะไกล หรือเปลี่ยนเป็นงานที่ต้องไปหน้างานก่อนจึงส่งช่างได้
          </p>
        ) : (
          <>
            <div className="mb-1 text-sm text-ink-2">ช่างผู้รับผิดชอบ</div>
            {load.kind === 'loading' && <p className="text-ink-2">กำลังโหลดรายชื่อช่าง...</p>}
            {load.kind === 'error' && (
              <p role="alert" className="text-sla-breach">
                {load.message}
              </p>
            )}
            {load.kind === 'ready' && (
              <EngineerSelect
                items={items}
                selectedId={selectedId}
                onSelect={setSelectedId}
                disabled={sending}
                current={ticket.engineer}
              />
            )}
            {error && (
              <p role="alert" className="mt-2 text-sm text-sla-breach">
                {error}
              </p>
            )}
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null)
                  setError(null)
                }}
                disabled={!selected || sending}
                className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-surface px-3.5 py-1.5 font-medium text-ink hover:bg-paper disabled:text-ink-2 disabled:hover:bg-surface"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={send}
                disabled={!selected || sending}
                className="inline-flex items-center gap-1.5 rounded-sm border border-brand bg-brand px-3.5 py-1.5 font-medium text-white hover:bg-brand-hover disabled:border-line-strong disabled:bg-line disabled:text-ink-2"
              >
                <Truck aria-hidden="true" className="size-4 shrink-0" />
                {selected ? `ส่ง${firstName(selected.name)}ไปหน้างาน` : 'ส่งช่างไปหน้างาน'}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
