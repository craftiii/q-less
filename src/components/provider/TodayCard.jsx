import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useStats } from '../../hooks/useStats.js'
import { toDay } from '../../utils/dateTime.js'
import { hoursLabel } from '../../utils/stats.js'

/** What the salon got done today, leads to statistics and history */
export function TodayCard({ providerId }) {
  const { data } = useStats(providerId, { from: toDay(), to: toDay() })
  return (
    <Link to="/provider/stats" className="flex items-center gap-4 rounded-2xl bg-ticket-400 px-5 py-4 text-brand-900">
      <span className="text-6xl font-black leading-none tracking-tighter tabular-nums">{data?.customers ?? '–'}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold leading-snug">{data?.customers === 1 ? 'Kunde heute geschafft' : 'Kunden heute geschafft'}</span>
        <span className="block text-sm">{data?.customers > 0 ? `${hoursLabel(data.work_min)} am Kunden. ` : ''}Statistik und Verlauf ansehen</span>
      </span>
      <ChevronRight size={24} className="shrink-0" aria-hidden="true" />
    </Link>
  )
}
