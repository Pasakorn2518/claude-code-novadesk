import { Link } from 'react-router'
import type { TicketListItem } from '../lib/api'
import { EngineerCell } from './EngineerCell'
import { SlaFuse } from './SlaFuse'
import { PriorityBars, StatusLabel, TierBadge } from './TicketBadges'

// เส้นสีด้านซ้าย 3px เฉพาะใกล้เกิน (risk) และเกิน (breach)
const ROW_EDGE = {
  risk: 'shadow-[inset_3px_0_0_var(--color-sla-risk)]',
  breach: 'shadow-[inset_3px_0_0_var(--color-sla-breach)]'
} as const

const th = 'border-b border-line px-3 py-2 text-left text-sm font-medium text-ink-2'

export const TicketTable = ({ items }: { items: TicketListItem[] }) => (
  <div className="overflow-hidden rounded-md border border-line bg-surface">
    <table className="w-full border-collapse">
      <thead>
        <tr>
          <th className={`${th} w-[84px]`}>Ticket</th>
          <th className={th}>เรื่องและลูกค้า</th>
          <th className={`${th} w-[86px]`}>สัญญา</th>
          <th className={`${th} w-[76px]`}>ระดับ</th>
          <th className={`${th} w-[150px]`}>สถานะ</th>
          <th className={`${th} w-[170px]`}>ช่าง</th>
          <th className={`${th} w-[226px]`}>SLA ขั้นถัดไป</th>
        </tr>
      </thead>
      <tbody>
        {items.map((ticket) => {
          const edge = ticket.sla.state === 'risk' || ticket.sla.state === 'breach'
          return (
            <tr
              key={ticket.id}
              className={`border-b border-line last:border-b-0 hover:bg-row-hover ${edge ? ROW_EDGE[ticket.sla.state as 'risk' | 'breach'] : ''}`}
            >
              <td className="px-3 py-3 text-sm whitespace-nowrap">
                <Link to={`/tickets/${ticket.code}`} className="text-brand hover:underline">
                  {ticket.code}
                </Link>
              </td>
              <td className="px-3 py-3">
                <span className="block font-medium">{ticket.title}</span>
                <span className="text-sm text-ink-2">{ticket.customer.name}</span>
              </td>
              <td className="px-3 py-3">
                <TierBadge tier={ticket.contract.tier} label={ticket.contract.tierLabel} />
              </td>
              <td className="px-3 py-3">
                <PriorityBars level={ticket.priority} />
              </td>
              <td className="px-3 py-3">
                <StatusLabel status={ticket.status} label={ticket.statusLabel} />
              </td>
              <td className="px-3 py-3">
                <EngineerCell engineer={ticket.engineer} />
              </td>
              <td className="px-3 py-3">
                <SlaFuse {...ticket.sla} />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  </div>
)
