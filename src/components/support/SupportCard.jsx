import { useSupportAccess } from '../../hooks/useSupportAccess.js'
import { formatDateTime, formatTime } from '../../utils/dateTime.js'
import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'

/** The owner lets Q-Less in, once and for a limited time */
export function SupportCard() {
  const { status, code, error, create, end } = useSupportAccess()
  if (!status) return error && <p className="text-sm text-red-700" role="alert">{error}</p>
  const active = status.active_until

  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-bold">Hilfe vom Support</h2>
      {active ? (
        <>
          <p className="rounded-xl bg-ticket-200 px-4 py-3 font-semibold text-brand-900">Der Support ist gerade in deinem Salon, höchstens bis {formatTime(active)}.</p>
          <Button variant="danger" className="w-full" onClick={end}>Zugriff jetzt beenden</Button>
        </>
      ) : code ? (
        <>
          <p className="text-center font-mono text-4xl font-bold tracking-widest" aria-label={`Supportcode ${code.split('').join(' ')}`}>{code.slice(0, 4)}-{code.slice(4)}</p>
          <p className="text-sm text-gray-600">Gib den Code nur dem Q-Less-Support. Er gilt einmal und bis {formatTime(status.code_expires_at)}. Danach kann der Support 60 Minuten lang alles in deinem Salon sehen und ändern.</p>
          <Button variant="secondary" className="w-full" onClick={end}>Code zurückziehen</Button>
        </>
      ) : (
        <>
          <p className="text-sm text-gray-600">Ohne deinen Code kommt der Support nicht in deinen Salon. Für jede Hilfe brauchst du einen neuen.</p>
          <Button variant="secondary" className="w-full" onClick={create}>Supportcode erzeugen</Button>
        </>
      )}
      {status.history.length > 0 && (
        <details className="text-sm text-gray-600">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium">Letzte Zugriffe</summary>
          <ul className="space-y-1">
            {status.history.map(h => <li key={h.started_at}>{formatDateTime(h.started_at)} bis {formatTime(h.ended_at)}</li>)}
          </ul>
        </details>
      )}
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    </Card>
  )
}
