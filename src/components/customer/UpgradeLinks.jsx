import { Link } from 'react-router-dom'
import { ChevronRight, Scissors, Store } from 'lucide-react'

const STEPS = [
  ['/upgrade/team', Scissors, 'Ich arbeite in einem Salon', 'Mit dem Code von deinem Chef'],
  ['/upgrade/salon', Store, 'Ich habe einen Salon', 'Warteschlange für deinen Laden einrichten'],
]

/** Everyone starts as a customer and moves up from here */
export function UpgradeLinks() {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">Mehr mit Q-Less</h2>
      {STEPS.map(([to, Icon, title, text]) => (
        <Link key={to} to={to} className="flex items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4">
          <Icon size={24} className="shrink-0 text-brand-500" aria-hidden="true" />
          <span className="flex-1"><span className="block font-semibold">{title}</span><span className="block text-sm text-gray-600">{text}</span></span>
          <ChevronRight size={22} className="text-gray-400" aria-hidden="true" />
        </Link>
      ))}
    </section>
  )
}
