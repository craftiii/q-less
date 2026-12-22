import { useEffect, useState } from 'react'
import { getTodayStats } from '../../services/statsService.js'
import { StatStrip } from '../ui/StatStrip.jsx'

export function StatsBar({ providerId, refreshKey }) {
  const [stats, setStats] = useState(null)

  useEffect(() => {
    if (!providerId) return
    getTodayStats(providerId).then(setStats).catch(console.error)
  }, [providerId, refreshKey])

  if (!stats) return null

  return (
    <StatStrip items={[
      { label: 'Heute', value: stats.total },
      { label: 'Fertig', value: stats.done },
      { label: 'Ø Warten', value: stats.avgWaitMin != null ? `${stats.avgWaitMin} Min.` : '–' },
      { label: 'Abgesagt', value: stats.cancelled },
    ]} />
  )
}
