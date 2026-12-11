import { Bell, ChevronDown, FileText } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { SlaFuse } from '../components/SlaFuse'
import { EngineerCell } from '../components/EngineerCell'
import { TierBadge } from '../components/TicketBadges'
import {
  getJson,
  patchJson,
  type AlertRule,
  type CustomerBreach,
  type SlaSummary,
  type TicketListItem
} from '../lib/api'

type Data = {
  summary: SlaSummary
  attention: TicketListItem[]
  breaches: CustomerBreach[]
  rules: AlertRule[]
  loadedAt: Date
}

type State =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: Data }

const REFRESH_MS = 60_000

const thaiTime = (date: Date) =>
  new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date)

// ตารางเป้าหมายตามสัญญา (ตรงกับ docs/design/design.md หัวข้อ 5 และ api/modules/sla/sla-targets.ts)
const TIER_TABLE = [
  {
    tier: 'premium',
    label: 'Premium',
    hours: '24 ชม. ทุกวัน',
    ack: '15 นาที',
    onsite: '2 ชม.',
    resolve: '6 ชม.'
  },
  {
    tier: 'standard',
    label: 'Standard',
    hours: 'จ.-ศ. 08:30-17:30',
    ack: '30 นาที',
    onsite: '4 ชม. ทำการ',
    resolve: '1 วันทำการ'
  },
  {
    tier: 'basic',
    label: 'Basic',
    hours: 'จ.-ศ. 08:30-17:30',
    ack: '2 ชม. ทำการ',
    onsite: '1 วันทำการ',
    resolve: '3 วันทำการ'
  }
] as const

const card = 'rounded-md border border-line bg-surface'
const cardHead = 'flex items-center justify-between gap-3 border-b border-line px-4 py-3'
const th = 'border-b border-line px-4 py-1.5 text-left font-medium text-ink-2'
const td = 'border-b border-line px-4 py-1.5 align-top'
const secondaryButton =
  'inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-surface px-3.5 py-1.5 font-medium text-ink disabled:cursor-not-allowed disabled:text-ink-2'

const SummaryCard = ({
  title,
  value,
  unit,
  valueClass = '',
  note,
  children
}: {
  title: string
  value: string
  unit: string
  valueClass?: string
  note?: string
  children?: ReactNode
}) => (
  <div className={`${card} p-4`}>
    <h2 className="text-sm font-medium text-ink-2">{title}</h2>
    <div className={`mt-1 text-2xl font-semibold tabular-nums ${valueClass}`}>
      {value}
      <small className="ml-1 text-base font-medium text-ink-2">{unit}</small>
    </div>
    {children}
    {note ? <p className="mt-1 text-sm text-ink-2">{note}</p> : null}
  </div>
)

const Switch = ({
  checked,
  label,
  onChange
}: {
  checked: boolean
  label: string
  onChange: (next: boolean) => void
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative mt-1 h-5 w-[34px] shrink-0 rounded-full ${checked ? 'bg-brand' : 'bg-line-strong'}`}
  >
    <span
      className={`absolute top-0.5 size-4 rounded-full bg-surface ${checked ? 'left-4' : 'left-0.5'}`}
    />
  </button>
)

export const SlaDashboardPage = () => {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [ruleError, setRuleError] = useState<string | null>(null)

  const load = useCallback((signal?: AbortSignal) => {
    Promise.all([
      getJson<SlaSummary>('/api/sla/summary', signal),
      getJson<{ items: TicketListItem[] }>('/api/sla/attention', signal),
      getJson<{ items: CustomerBreach[] }>('/api/sla/breaches-by-customer?days=30', signal),
      getJson<{ items: AlertRule[] }>('/api/sla/alert-rules', signal)
    ])
      .then(([summary, attention, breaches, rules]) =>
        setState({
          kind: 'ready',
          data: {
            summary,
            attention: attention.items,
            breaches: breaches.items,
            rules: rules.items,
            loadedAt: new Date()
          }
        })
      )
      .catch((error: unknown) => {
        if (signal?.aborted) return
        const message = error instanceof Error ? error.message : 'โหลดข้อมูล SLA ไม่สำเร็จ'
        // รีเฟรชอัตโนมัติที่พลาดไม่ควรทับข้อมูลที่แสดงอยู่
        setState((prev) => (prev.kind === 'ready' ? prev : { kind: 'error', message }))
      })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    const timer = setInterval(() => load(controller.signal), REFRESH_MS)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [load])

  const toggleRule = async (rule: AlertRule, enabled: boolean) => {
    setRuleError(null)
    try {
      const updated = await patchJson<AlertRule>(`/api/sla/alert-rules/${rule.id}`, { enabled })
      setState((prev) =>
        prev.kind === 'ready'
          ? {
              kind: 'ready',
              data: {
                ...prev.data,
                rules: prev.data.rules.map((r) => (r.id === updated.id ? updated : r))
              }
            }
          : prev
      )
    } catch (error) {
      setRuleError(error instanceof Error ? error.message : 'บันทึกกฎไม่สำเร็จ ลองใหม่อีกครั้ง')
    }
  }

  return (
    <div className="px-8 pt-6 pb-8">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">SLA วันนี้</h1>
          <p className="mt-0.5 text-sm text-ink-2">
            {state.kind === 'ready'
              ? `ลูกค้าทุกสัญญา ข้อมูล ณ ${thaiTime(state.data.loadedAt)} อัปเดตทุก 1 นาที`
              : 'ลูกค้าทุกสัญญา'}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled title="ยังไม่เปิดใช้งาน" className={secondaryButton}>
            สัญญา: ทั้งหมด
            <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
          </button>
          <button type="button" disabled title="ยังไม่เปิดใช้งาน" className={secondaryButton}>
            <FileText aria-hidden="true" className="size-4 shrink-0" />
            ออกรายงาน SLA ประจำเดือน
          </button>
        </div>
      </div>

      {state.kind === 'loading' ? (
        <p role="status" className="py-12 text-center text-ink-2">
          กำลังโหลดข้อมูล SLA
        </p>
      ) : null}

      {state.kind === 'error' ? (
        <div role="alert" className={`${card} p-4`}>
          <p className="font-medium">โหลดข้อมูล SLA ไม่ได้</p>
          <p className="mt-1 text-sm text-ink-2">{state.message}</p>
          <button
            type="button"
            onClick={() => {
              setState({ kind: 'loading' })
              load()
            }}
            className={`${secondaryButton} mt-3`}
          >
            ลองใหม่
          </button>
        </div>
      ) : null}

      {state.kind === 'ready' ? (
        <Ready data={state.data} ruleError={ruleError} onToggle={toggleRule} />
      ) : null}
    </div>
  )
}

const Ready = ({
  data,
  ruleError,
  onToggle
}: {
  data: Data
  ruleError: string | null
  onToggle: (rule: AlertRule, enabled: boolean) => void
}) => {
  const { summary, attention, breaches, rules } = data
  const { compliance } = summary
  const maxBreach = Math.max(1, ...breaches.map((b) => b.count))

  return (
    <>
      <section className="mb-6 grid grid-cols-4 gap-4" aria-label="สรุป SLA">
        <SummaryCard
          title="ทำได้ตาม SLA (30 วัน)"
          value={compliance.percent === null ? '-' : `${compliance.percent}%`}
          unit={`เป้าหมาย ${compliance.targetPercent}%`}
          note={compliance.percent === null ? 'ยังไม่มี Ticket ที่ปิดใน 30 วัน' : undefined}
        >
          {compliance.percent !== null ? (
            <div className="relative mt-2 h-1.5 rounded-full bg-line" aria-hidden="true">
              <span
                className="absolute inset-y-0 left-0 rounded-full bg-ink"
                style={{ width: `${compliance.percent}%` }}
              />
              <i
                className="absolute -top-1 -bottom-1 w-0.5 bg-ink"
                style={{ left: `${compliance.targetPercent}%` }}
              />
            </div>
          ) : null}
        </SummaryCard>
        <SummaryCard
          title="เกิน SLA ตอนนี้"
          value={String(summary.breachNow.count)}
          unit="Ticket"
          valueClass={summary.breachNow.count > 0 ? 'text-sla-breach' : ''}
          note={
            summary.breachNow.longestOverdue
              ? `เกินนานที่สุด ${summary.breachNow.longestOverdue.text}`
              : 'ไม่มี Ticket ที่เกิน SLA'
          }
        />
        <SummaryCard
          title="จะเกินภายใน 1 ชม."
          value={String(summary.breachWithinHour.count)}
          unit="Ticket"
          valueClass={summary.breachWithinHour.count > 0 ? 'text-sla-risk' : ''}
          note={`ยังไม่มีช่าง ${summary.breachWithinHour.withoutEngineer} รายการ`}
        />
        <SummaryCard title="หยุดนับ (รอลูกค้า)" value={String(summary.paused.count)} unit="Ticket" />
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)_364px] items-start gap-6">
        <div className="grid gap-4">
          <section className={card} aria-labelledby="attention-title">
            <div className={cardHead}>
              <h2 id="attention-title" className="text-base font-semibold">
                ต้องจัดการก่อน
              </h2>
              <Link to="/tickets" className="text-brand hover:underline">
                ดูในคิวงาน
              </Link>
            </div>
            {attention.length === 0 ? (
              <p className="px-4 py-6 text-ink-2">
                ไม่มี Ticket ที่เกินหรือใกล้เกิน SLA ดูงานที่ยังไม่มีช่างในคิวงาน
              </p>
            ) : (
              <ul className="m-0 list-none p-0">
                {attention.map((ticket) => (
                  <li
                    key={ticket.id}
                    className="grid grid-cols-[64px_minmax(0,1fr)_76px_112px_272px] items-center gap-3 border-b border-line px-4 py-3 last:border-b-0"
                  >
                    <span className="text-sm whitespace-nowrap text-ink-2">{ticket.code}</span>
                    <span>
                      <span className="block font-medium">{ticket.title}</span>
                      <span className="text-sm text-ink-2">
                        {ticket.customer.name}, P{ticket.priority}
                      </span>
                    </span>
                    <span className="justify-self-start">
                      <TierBadge tier={ticket.contract.tier} label={ticket.contract.tierLabel} />
                    </span>
                    <EngineerCell
                      engineer={
                        ticket.engineer && {
                          ...ticket.engineer,
                          name: ticket.engineer.name.split(' ')[0] ?? ticket.engineer.name
                        }
                      }
                    />
                    <SlaFuse {...ticket.sla} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={card} aria-labelledby="tier-title">
            <div className={cardHead}>
              <h2 id="tier-title" className="text-base font-semibold">
                SLA ตามระดับสัญญา
              </h2>
            </div>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className={th}>สัญญา</th>
                  <th className={th}>ตอบรับ</th>
                  <th className={th}>ถึงหน้างาน</th>
                  <th className={th}>แก้ไขเสร็จ</th>
                </tr>
              </thead>
              <tbody>
                {TIER_TABLE.map((row) => (
                  <tr key={row.tier}>
                    <td className={td}>
                      <TierBadge tier={row.tier} label={row.label} />
                      <small className="block text-xs text-ink-2">{row.hours}</small>
                    </td>
                    <td className={td}>{row.ack}</td>
                    <td className={td}>{row.onsite}</td>
                    <td className={td}>{row.resolve}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-4 py-2 text-sm text-ink-2">
              คำขอบริการ (P4) ทุกสัญญา: แก้ไขเสร็จภายใน 3 วันทำการ ไม่มีขั้นถึงหน้างาน
            </div>
          </section>
        </div>

        <div className="grid gap-4">
          <section className={card} aria-labelledby="breach-title">
            <div className={cardHead}>
              <h2 id="breach-title" className="text-base font-semibold">
                เกิน SLA แยกตามลูกค้า (30 วัน)
              </h2>
            </div>
            {breaches.length === 0 ? (
              <p className="p-4 text-ink-2">ไม่มี Ticket ที่เกิน SLA ใน 30 วันที่ผ่านมา</p>
            ) : (
              <div className="grid gap-3 p-4">
                {breaches.map((b) => (
                  <div
                    key={b.customerId}
                    className="grid grid-cols-[140px_1fr_28px] items-center gap-2 text-sm"
                  >
                    <span>{b.name}</span>
                    <div className="h-2.5 rounded-xs bg-paper" aria-hidden="true">
                      <span
                        className="block h-full rounded-xs bg-ink-2"
                        style={{ width: `${(b.count / maxBreach) * 100}%` }}
                      />
                    </div>
                    <b className="text-right font-semibold tabular-nums">{b.count}</b>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={card} aria-labelledby="rules-title">
            <div className={cardHead}>
              <h2 id="rules-title" className="flex items-center gap-1.5 text-base font-semibold">
                <Bell aria-hidden="true" className="size-4 shrink-0" />
                การแจ้งเตือน
              </h2>
            </div>
            {ruleError ? (
              <p role="alert" className="border-b border-line px-4 py-2 text-sm">
                {ruleError}
              </p>
            ) : null}
            <ul className="m-0 list-none p-0">
              {rules.map((rule) => (
                <li
                  key={rule.id}
                  className="grid grid-cols-[1fr_auto] gap-3 border-b border-line px-4 py-3 last:border-b-0"
                >
                  <div>
                    <strong className="block font-medium">{rule.title}</strong>
                    <span className="block text-sm text-ink-2">{rule.description}</span>
                  </div>
                  <Switch
                    checked={rule.enabled}
                    label={rule.title}
                    onChange={(next) => onToggle(rule, next)}
                  />
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  )
}
