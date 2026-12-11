import type { TicketEvent } from '../lib/api'
import { formatTime, initialsOf } from '../lib/format'

const Avatar = ({ name }: { name: string }) => (
  <span
    aria-hidden="true"
    className="inline-grid size-[26px] shrink-0 place-items-center rounded-full bg-avatar text-2xs font-semibold text-ink"
  >
    {initialsOf(name)}
  </span>
)

const Paragraphs = ({ body }: { body: string }) => (
  <>
    {body.split('\n').map((line, index) => (
      <p key={index} className="mb-2 max-w-[68ch] last:mb-0">
        {line}
      </p>
    ))}
  </>
)

/** ประวัติการสนทนา: ข้อความลูกค้า/ตอบกลับ, บันทึกภายใน (พื้นครีม), เหตุการณ์ระบบ (บรรทัดเล็กไม่มีกรอบ) */
export const TicketTimeline = ({ events }: { events: TicketEvent[] }) => (
  <section aria-label="ประวัติการสนทนา" className="grid min-w-0 gap-4">
    {events
      .filter((event) => !(event.kind === 'system' && event.body.startsWith('รับแจ้งเหตุ')))
      .map((event) => {
        if (event.kind === 'system') {
          return (
            <div key={event.id} className="pl-[38px] text-sm text-ink-2">
              {event.body} <span className="ml-1 tabular-nums">{formatTime(event.createdAt)}</span>
            </div>
          )
        }
        const internal = event.kind === 'internal_note'
        return (
          <article key={event.id} className="grid grid-cols-[26px_1fr] gap-3">
            <Avatar name={event.author} />
            <div
              className={`rounded-md border px-4 py-3 ${internal ? 'border-note-line bg-note' : 'border-line bg-surface'}`}
            >
              <div className="mb-1 flex justify-between gap-3 text-sm text-ink-2">
                <b className="font-semibold text-ink">
                  {event.author}
                  {internal && ' (บันทึกภายใน)'}
                </b>
                <span className="tabular-nums">{formatTime(event.createdAt)}</span>
              </div>
              <Paragraphs body={event.body} />
            </div>
          </article>
        )
      })}
  </section>
)
