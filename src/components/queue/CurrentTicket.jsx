import { Ticket } from '../ui/Ticket.jsx'
import { entryTitle, serviceLabel } from '../../utils/queueLane.js'

/** Who is in the chair right now, with the buttons below the tear line */
export function CurrentTicket({ entry, children }) {
  return (
    <Ticket
      ground="#f3f6f4"
      top={
        <div className="px-5 pt-4 pb-4">
          <p className="text-sm font-semibold">Gerade dran</p>
          <p className="text-xl font-extrabold leading-tight">{entryTitle(entry)}</p>
          <p className="text-sm">{serviceLabel(entry)}</p>
        </div>
      }
      bottom={<div className="flex flex-col gap-1 px-5 pt-4 pb-4">{children}</div>}
    />
  )
}
