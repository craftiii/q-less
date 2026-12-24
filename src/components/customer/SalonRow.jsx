import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { distanceLabel } from '../../utils/distanceCalculator.js'
import { peopleLabel } from '../../utils/salonLoad.js'

/** One salon in a list. Leads to how busy it is, or straight to the check-in with "to" */
export function SalonRow({ salon, to = `/salon/${salon.qr_token}`, action }) {
  const line = salon.waiting == null ? null : salon.queue_open ? (salon.waiting === 0 ? 'Gerade wartet niemand' : `${peopleLabel(salon.waiting)} in der Schlange`) : 'Gerade geschlossen'
  return (
    <div className="flex items-center rounded-2xl border border-gray-200 bg-white">
      <Link to={to} className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3 px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold leading-snug">{salon.name}</span>
          {salon.address && <span className="block text-sm text-gray-500">{salon.address}</span>}
          {line && <span className="block text-sm font-medium text-brand-700">{line}</span>}
        </span>
        {salon.meters != null && <span className="shrink-0 font-semibold tabular-nums">{distanceLabel(salon.meters)}</span>}
        {!action && <ChevronRight size={22} className="shrink-0 text-gray-400" aria-hidden="true" />}
      </Link>
      {action}
    </div>
  )
}
