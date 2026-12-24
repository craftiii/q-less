import { Badge } from '../ui/Badge.jsx'
import { Card } from '../ui/Card.jsx'
import { formatTime } from '../../utils/dateTime.js'

const KIND_BADGE = { no_show: ['red', 'Nicht erschienen'], cancelled: ['gray', 'Abgesagt'] }

export function HistoryList({ entries, showStaff }) {
  if (entries.length === 0) return <p className="py-8 text-center text-gray-500">An diesem Tag gibt es keine Einträge.</p>
  return (
    <ol className="space-y-2">
      {entries.map(e => {
        const badge = KIND_BADGE[e.kind]
        const details = [
          showStaff && e.staff?.name,
          e.minutes != null && `${e.minutes} Min.`,
          e.wait_min != null && `${e.wait_min} Min. gewartet`,
          e.is_appointment && 'Termin',
        ].filter(Boolean)
        return (
          <li key={e.id}>
            <Card className="flex items-center gap-3 !py-3">
              <span className={`w-14 shrink-0 text-lg font-extrabold tabular-nums ${badge ? 'text-gray-500' : 'text-brand-500'}`}>{formatTime(e.at)}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-snug">{e.customer_name ? `${e.customer_name}, ${e.service}` : e.service}</p>
                {details.length > 0 && <p className="text-sm text-gray-600">{details.join(' · ')}</p>}
              </div>
              {badge && <Badge color={badge[0]}>{badge[1]}</Badge>}
            </Card>
          </li>
        )
      })}
    </ol>
  )
}
