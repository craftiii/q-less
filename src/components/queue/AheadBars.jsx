import { ProgressBar } from '../ui/ProgressBar.jsx'
import { useNow } from '../../hooks/useNow.js'
import { minutesLeft, progressPercent } from '../../utils/salonLoad.js'

/** One bar per treatment before mine. Deliberately without saying what is being done */
export function AheadBars({ ahead }) {
  const now = useNow()
  if (!ahead?.length) return null
  return (
    <section className="rounded-2xl bg-white/10 p-4">
      <h2 className="mb-3 font-bold">{ahead.length === 1 ? 'Noch einer vor dir' : `Noch ${ahead.length} vor dir`}</h2>
      <ol className="space-y-3">
        {ahead.map((item, i) => (
          <li key={i}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{item.running ? 'Läuft gerade' : `Platz ${i + 1 - ahead.filter(a => a.running).length}`}</span>
              <span className="text-brand-100">{item.running ? `noch ca. ${minutesLeft(item, now)} Min.` : 'wartet'}</span>
            </div>
            <ProgressBar tone="dark" label={item.running ? 'Laufende Behandlung' : 'Wartet noch'}
              percent={item.running ? progressPercent(item, now) : null} />
          </li>
        ))}
      </ol>
    </section>
  )
}
