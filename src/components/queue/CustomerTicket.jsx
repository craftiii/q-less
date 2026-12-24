import { Avatar } from '../ui/Avatar.jsx'
import { Ticket } from '../ui/Ticket.jsx'

/** The customer's own ticket: place, wait time, service and staff member */
export function CustomerTicket({ entry }) {
  const minutes = entry.wait_min
  return (
    <Ticket
      ground="#083c3f"
      top={
        <div className="px-6 pt-6 pb-5 text-center">
          <p className="text-lg font-semibold">Dein Platz</p>
          <p className="text-[9rem] font-black leading-[0.95] tracking-tighter tabular-nums">{entry.place ?? '–'}</p>
        </div>
      }
      bottom={
        <div className="px-6 pt-5 pb-6 space-y-4">
          {minutes != null && (
            <p className="text-center text-3xl font-extrabold leading-tight">
              {minutes < 1 ? 'Gleich dran' : `ca. ${minutes} Min.`}
            </p>
          )}
          <div className="flex items-center gap-3">
            {entry.staff_id && <Avatar name={entry.staff?.name} color={entry.staff?.color} path={entry.staff?.avatar_path} />}
            <div className="min-w-0">
              <p className="font-semibold leading-snug">{entry.services?.name}</p>
              <p className="text-sm">{entry.staff_id ? `bei ${entry.staff?.name ?? '—'}` : 'beim nächsten freien Mitarbeiter'}</p>
            </div>
          </div>
        </div>
      }
    />
  )
}
