import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'
import { Spinner } from '../ui/Spinner.jsx'
import { entryTitle, isUpcomingAppointment } from '../../utils/queueLane.js'

/** Free lane: who comes next and the button to call them */
export function NextUp({ next, busy, onNext, onCall }) {
  if (!next) return (
    <div className="rounded-2xl border-2 border-dashed border-gray-300 py-6 text-center font-medium text-gray-500">Frei</div>
  )

  const upcoming = isUpcomingAppointment(next)
  return (
    <Card className="p-5">
      <p className="text-sm text-gray-500">{upcoming ? 'Frei bis zum Termin' : 'Als Nächstes'}</p>
      <p className="mb-4 text-xl font-extrabold leading-tight">{entryTitle(next)}</p>
      <Button
        variant={upcoming ? 'secondary' : 'primary'}
        className="w-full"
        onClick={() => (upcoming ? onCall(next.id) : onNext())}
        disabled={busy}
      >
        {busy ? <Spinner size="sm" /> : upcoming ? 'Schon da, jetzt drannehmen' : 'Aufrufen'}
      </Button>
    </Card>
  )
}
