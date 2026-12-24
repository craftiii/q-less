import { Check } from 'lucide-react'
import { FEATURES } from '../../utils/features.js'

export function FeatureList({ role }) {
  return (
    <ul className="space-y-3 text-left">
      {FEATURES[role].map(([title, text]) => (
        <li key={title} className="flex gap-3">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ticket-400 text-brand-900"><Check size={15} strokeWidth={3} aria-hidden="true" /></span>
          <span><span className="block font-semibold">{title}</span><span className="block text-sm text-gray-600">{text}</span></span>
        </li>
      ))}
    </ul>
  )
}
