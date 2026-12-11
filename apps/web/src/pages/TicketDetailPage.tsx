import { Phone } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { CustomerPanel } from '../components/CustomerPanel'
import { DispatchPanel } from '../components/DispatchPanel'
import { SlaFuse } from '../components/SlaFuse'
import { SLA_TEXT, SlaSteps } from '../components/SlaSteps'
import { PriorityBars, TierBadge } from '../components/TicketBadges'
import { TicketTimeline } from '../components/TicketTimeline'
import { Toast } from '../components/Toast'
import { getJson, type TicketDetail } from '../lib/api'
import { formatReported, formatTime } from '../lib/format'

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; ticket: TicketDetail; loadedAt: Date }

const TIER_LABEL = { premium: 'Premium', standard: 'Standard', basic: 'Basic' } as const
const CHANNEL_TEXT = {
  phone: 'แจ้งทางโทรศัพท์',
  email: 'แจ้งทางอีเมล',
  line: 'แจ้งทาง LINE',
  portal: 'แจ้งผ่านพอร์ทัล'
} as const

export const TicketDetailPage = () => {
  const { code = '' } = useParams()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [toast, setToast] = useState<string | null>(null)
  const closeToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    const controller = new AbortController()
    getJson<TicketDetail>(`/api/tickets/${encodeURIComponent(code)}`, controller.signal)
      .then((ticket) => setState({ kind: 'ready', ticket, loadedAt: new Date() }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({
          kind: 'error',
          message: error instanceof Error ? error.message : 'โหลด Ticket ไม่สำเร็จ ลองใหม่อีกครั้ง'
        })
      })
    return () => controller.abort()
  }, [code, reloadKey])

  useEffect(() => {
    document.title = `${code} · NovaDesk`
  }, [code])

  const breadcrumb = (
    <nav aria-label="เส้นทาง" className="mb-2 text-sm text-ink-2">
      <Link to="/tickets" className="text-brand hover:underline">
        คิวงาน
      </Link>{' '}
      / <span>{code}</span>
    </nav>
  )

  if (state.kind !== 'ready') {
    return (
      <section className="px-8 pt-6 pb-8">
        {breadcrumb}
        {state.kind === 'loading' ? (
          <p className="text-ink-2">กำลังโหลด Ticket...</p>
        ) : (
          <p role="alert" className="rounded-md border border-line bg-surface px-4 py-3">
            {state.message}
          </p>
        )}
      </section>
    )
  }

  const { ticket, loadedAt } = state
  const { sla } = ticket
  const due = new Date(loadedAt.getTime() + sla.remainingMinutes * 60_000)
  const showFuse = sla.stage !== null

  return (
    <section className="px-8 pt-6 pb-8">
      {breadcrumb}
      <header className="mb-4">
        <h1 className="text-xl font-semibold">{ticket.title}</h1>
        <div className="mt-0.5 flex items-center gap-2 text-sm text-ink-2">
          {ticket.customer.name}
          <TierBadge tier={ticket.contract.tier} label={TIER_LABEL[ticket.contract.tier]} />
          <PriorityBars level={ticket.priority} showWord />
          <span className="inline-flex items-center gap-1">
            {ticket.channel === 'phone' && (
              <Phone aria-hidden="true" className="size-3.5 shrink-0" />
            )}
            {ticket.channel ? `${CHANNEL_TEXT[ticket.channel]} ` : 'แจ้งเมื่อ '}
            {formatReported(ticket.reportedAt, loadedAt)}
          </span>
        </div>
      </header>

      <SlaSteps ticket={ticket} now={loadedAt} />

      <div className="grid grid-cols-[1fr_348px] items-start gap-6">
        <TicketTimeline events={ticket.events} />

        <aside aria-label="รายละเอียด Ticket" className="grid gap-4">
          <section aria-labelledby="sla-title" className="rounded-md border border-line bg-surface">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <h2 id="sla-title" className="text-base font-semibold">
                SLA ขั้นถัดไป
              </h2>
              {sla.stage && (
                <span className="text-sm text-ink-2">
                  {sla.stageName}
                  {sla.target && ` ${sla.target}`}
                </span>
              )}
            </div>
            <div className="p-4">
              <p className={`mb-2 text-lg font-semibold ${SLA_TEXT[sla.state]}`}>{sla.label}</p>
              {showFuse && (
                <SlaFuse
                  state={sla.state}
                  emphasis={false}
                  usedPercent={sla.usedPercent}
                  label={`รับแจ้ง ${formatTime(ticket.reportedAt)}`}
                  target={sla.state === 'paused' ? 'หยุดนับ' : `ครบกำหนด ${formatTime(due)}`}
                />
              )}
            </div>
          </section>

          <DispatchPanel
            ticket={ticket}
            onDispatched={(name) => {
              setToast(`ส่ง${name}ไปหน้างานแล้ว`)
              setReloadKey((key) => key + 1)
            }}
          />
          <CustomerPanel ticket={ticket} />
        </aside>
      </div>

      <Toast message={toast} onClose={closeToast} />
    </section>
  )
}
