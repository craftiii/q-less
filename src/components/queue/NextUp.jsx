import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'
import { Spinner } from '../ui/Spinner.jsx'
import { entryTitle, isUpcomingAppointment } from '../../utils/queueLane.js'

/** Free lane: who comes next and the button to call them */
export function NextUp({ next, busy, onNext, onCall }) {
  if (!next) return <Card><p className="text-center text-gray-400 text-sm py-1">Frei</p></Card>

  const upcoming = isUpcomingAppointment(next)
  return (
    <Card>
      <p className="text-xs text-gray-400 mb-2">
        {upcoming ? 'Frei bis zum Termin ' : 'Als Nächstes: '}
        <span className="font-medium text-gray-700">{entryTitle(next)}</span>
      </p>
      <Button
        variant={upcoming ? 'secondary' : 'primary'}
        className="w-full text-sm py-2"
        onClick={() => (upcoming ? onCall(next.id) : onNext())}
        disabled={busy}
      >
        {busy ? <Spinner size="sm" /> : upcoming ? 'Schon da, jetzt drannehmen' : 'Aufrufen'}
      </Button>
    </Card>
  )
}
