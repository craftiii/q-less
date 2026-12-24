import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, QrCode, Store, Ticket } from 'lucide-react'

const WAYS = [
  ['/scan', QrCode, 'QR-Code scannen', 'Du stehst vor dem Laden'],
  ['/salons', Store, 'Laden auswählen', 'Suchen, Lieblingsläden, letzte Besuche'],
]

/** The main thing a customer wants to do */
export function QueueUpCard() {
  const [open, setOpen] = useState(false)
  if (!open) return (
    <button onClick={() => setOpen(true)} className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-brand-500 text-xl font-bold text-white hover:bg-brand-600">
      <Ticket size={26} aria-hidden="true" />Anstellen
    </button>
  )
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">Wo möchtest du dich anstellen?</h2>
      {WAYS.map(([to, Icon, title, detail]) => (
        <Link key={to} to={to} className="flex min-h-[4.5rem] items-center gap-4 rounded-2xl bg-brand-500 px-4 py-3 text-white hover:bg-brand-600">
          <Icon size={30} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold leading-snug">{title}</span>
            <span className="block text-sm text-brand-100">{detail}</span>
          </span>
          <ChevronRight size={22} className="shrink-0" aria-hidden="true" />
        </Link>
      ))}
    </section>
  )
}
