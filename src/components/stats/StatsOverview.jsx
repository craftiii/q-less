import { Avatar } from '../ui/Avatar.jsx'
import { Card } from '../ui/Card.jsx'
import { BarList } from './BarList.jsx'
import { ColumnChart } from './ColumnChart.jsx'
import { StatTiles } from './StatTiles.jsx'
import { customersLabel, dayColumns, durationHint, hourColumns, hoursLabel, minutesLabel } from '../../utils/stats.js'

export function StatsOverview({ stats, period }) {
  const hours = hourColumns(stats.by_hour)
  return (
    <div className="space-y-4">
      <StatTiles tiles={[
        { label: 'Kunden bedient', value: stats.customers, note: period.before && `${stats.previous} ${period.before}` },
        { label: 'Zeit am Kunden', value: hoursLabel(stats.work_min) },
        { label: 'Ø Wartezeit', value: minutesLabel(stats.avg_wait), note: 'ohne Termine' },
        { label: 'Nicht erschienen', value: stats.no_shows, note: `${stats.cancelled} abgesagt` },
        ...(stats.appointments > 0
          ? [{ label: 'Termine pünktlich', value: `${stats.on_time} von ${stats.appointments}`, note: 'höchstens 5 Min. später' }] : []),
      ]} />

      {stats.customers === 0 && <p className="py-8 text-center text-gray-500">In diesem Zeitraum wurde noch niemand bedient.</p>}

      {stats.customers > 0 && (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {stats.by_day.length > 1 && <ColumnChart title="Kunden pro Tag" columns={dayColumns(stats.by_day)} unit={customersLabel} />}
          <ColumnChart title="Wann ist am meisten los?" columns={hours} unit={customersLabel} />

          {stats.by_staff && (
            <Card>
              <h2 className="mb-3 text-lg font-bold">Mitarbeiter</h2>
              <BarList rows={stats.by_staff.map(m => ({
                key: m.id, name: m.name, value: m.count, note: `${hoursLabel(m.work_min)} am Kunden`,
                lead: <Avatar name={m.name} color={m.color} path={m.avatar_path} />,
              }))} />
            </Card>
          )}

          <Card>
            <h2 className="mb-3 text-lg font-bold">Leistungen</h2>
            <BarList rows={stats.by_service.map(s => ({ key: s.name, name: s.name, value: s.count, note: durationHint(s) }))} />
          </Card>
        </div>
      )}
    </div>
  )
}
