import { Building2, Calendar, FileText, MapPin, type LucideIcon } from 'lucide-react'
import type { ContractTier, TicketDetail } from '../lib/api'
import { formatThaiDate } from '../lib/format'
import { TierBadge } from './TicketBadges'

const TIER_LABEL: Record<ContractTier, string> = {
  premium: 'Premium',
  standard: 'Standard',
  basic: 'Basic'
}
const SERVICE_HOURS: Record<ContractTier, string> = {
  premium: '24 ชม. ทุกวัน',
  standard: 'จ.-ศ. 08:30-17:30',
  basic: 'จ.-ศ. 08:30-17:30'
}

const Row = ({
  icon: Icon,
  term,
  children
}: {
  icon: LucideIcon
  term: string
  children: React.ReactNode
}) => (
  <>
    <dt className="flex items-center gap-1.5 text-ink-2">
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {term}
    </dt>
    <dd>{children}</dd>
  </>
)

export const CustomerPanel = ({ ticket }: { ticket: TicketDetail }) => {
  const { contract } = ticket
  return (
    <section className="rounded-md border border-line bg-surface">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-base font-semibold">ลูกค้าและสัญญา</h2>
      </div>
      <dl className="m-0 grid grid-cols-[112px_1fr] gap-x-3 gap-y-2 p-4 text-sm">
        <Row icon={Building2} term="ลูกค้า">
          {ticket.customer.name}
        </Row>
        <Row icon={FileText} term="สัญญา">
          {contract.number} <TierBadge tier={contract.tier} label={TIER_LABEL[contract.tier]} />
        </Row>
        <Row icon={Calendar} term="เวลาบริการ">
          {SERVICE_HOURS[contract.tier]}
        </Row>
        <Row icon={MapPin} term="หน้างาน">
          {ticket.site?.name ?? 'ยังไม่ระบุ'}
        </Row>
        <Row icon={Calendar} term="สิ้นสุดสัญญา">
          {formatThaiDate(contract.endDate)}
        </Row>
      </dl>
    </section>
  )
}
