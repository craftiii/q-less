import { useStats } from '../../hooks/useStats.js'
import { toDay } from '../../utils/dateTime.js'
import { minutesLabel } from '../../utils/stats.js'
import { StatStrip } from '../ui/StatStrip.jsx'

/** Today's numbers of the salon */
export function StatsBar({ providerId, refreshKey }) {
  const { data } = useStats(providerId, { from: toDay(), to: toDay() }, refreshKey)
  if (!data) return null
  return (
    <StatStrip items={[
      { label: 'Heute fertig', value: data.customers },
      { label: 'Ø Warten', value: minutesLabel(data.avg_wait) },
      { label: 'Nicht da', value: data.no_shows },
      { label: 'Abgesagt', value: data.cancelled },
    ]} />
  )
}
