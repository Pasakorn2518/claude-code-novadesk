import { Check } from 'lucide-react'
import type { SlaState, TicketDetail } from '../lib/api'
import { formatTime, formatTimeNear } from '../lib/format'

export const SLA_TEXT: Record<SlaState, string> = {
  ok: 'text-sla-ok',
  risk: 'text-sla-risk',
  breach: 'text-sla-breach',
  paused: 'text-ink-2'
}

const SLA_EDGE: Record<SlaState, string> = {
  ok: 'shadow-[inset_0_3px_0_var(--color-sla-ok)]',
  risk: 'shadow-[inset_0_3px_0_var(--color-sla-risk)]',
  breach: 'shadow-[inset_0_3px_0_var(--color-sla-breach)]',
  paused: 'shadow-[inset_0_3px_0_var(--color-sla-paused)]'
}

type Step = { name: string; done: boolean; detail: string | null }

const buildSteps = (ticket: TicketDetail): Step[] => {
  const steps: Step[] = [
    { name: 'รับแจ้ง', done: true, detail: formatTime(ticket.reportedAt) },
    {
      name: 'ตอบรับ',
      done: Boolean(ticket.acknowledgedAt),
      detail: ticket.acknowledgedAt ? formatTime(ticket.acknowledgedAt) : null
    }
  ]
  // Ticket ที่ไม่ต้องไปหน้างาน (รวม P4) แสดง 3 ขั้น
  if (ticket.requiresOnsite && ticket.priority !== 4) {
    steps.push({
      name: 'ถึงหน้างาน',
      done: Boolean(ticket.onsiteAt),
      detail: ticket.onsiteAt ? formatTime(ticket.onsiteAt) : null
    })
  }
  steps.push({ name: 'แก้ไขเสร็จ', done: ticket.status === 'resolved', detail: null })
  return steps
}

const currentIndex = (ticket: TicketDetail, steps: Step[]): number => {
  const stage = ticket.sla.stage
  if (stage === null) return -1
  if (stage === 'ack') return 1
  if (stage === 'onsite') return 2
  return steps.length - 1
}

/** ขั้น SLA: <ol> พร้อม aria-current="step" ที่ขั้นปัจจุบัน (design.md หัวข้อ 4 และ 8) */
export const SlaSteps = ({ ticket, now }: { ticket: TicketDetail; now: Date }) => {
  const steps = buildSteps(ticket)
  const current = currentIndex(ticket, steps)
  const { sla } = ticket
  const due = new Date(now.getTime() + sla.remainingMinutes * 60_000)
  // label จาก API เป็น "ถึงหน้างาน เหลือ 25 นาที" ตัดชื่อขั้นออกเหลือ "เหลือ 25 นาที"
  const remainingText = sla.label.replace(sla.stageName, '').trim()

  return (
    <ol
      aria-label="ขั้น SLA"
      className={`mb-6 grid rounded-md border border-line bg-surface ${steps.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}
    >
      {steps.map((step, index) => {
        const isCurrent = index === current
        return (
          <li
            key={step.name}
            aria-current={isCurrent ? 'step' : undefined}
            className={`px-4 py-3 not-last:border-r not-last:border-line ${isCurrent ? SLA_EDGE[sla.state] : ''}`}
          >
            <b className="flex items-center gap-1 font-semibold">
              {step.name}
              {step.done && <Check aria-hidden="true" className="size-4 shrink-0 text-sla-ok" />}
              {step.done && <span className="sr-only">(ผ่านแล้ว)</span>}
            </b>
            {isCurrent ? (
              <span className={`block text-sm font-semibold ${SLA_TEXT[sla.state]}`}>
                {sla.state === 'paused'
                  ? `หยุดนับ ${sla.target}`
                  : `ภายใน ${formatTimeNear(due, now)} ${remainingText}`}
              </span>
            ) : (
              step.detail && <span className="block text-sm text-ink-2">{step.detail}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
