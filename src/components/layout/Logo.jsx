import { Ticket } from '../ui/Ticket.jsx'

/** Word mark on a ticket, for the dark start screens */
export function Logo() {
  return (
    <Ticket
      ground="#083c3f"
      className="mx-auto w-48 -rotate-3"
      top={<p className="pt-5 pb-3 text-center text-4xl font-black tracking-tight">Q-Less</p>}
      bottom={<p className="py-2.5 text-center text-sm font-semibold">Deine Wartemarke</p>}
    />
  )
}
