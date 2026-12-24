import { Heart } from 'lucide-react'

export function FavoriteButton({ on, onChange, className = '' }) {
  return (
    <button type="button" aria-pressed={on} aria-label={on ? 'Aus den Favoriten entfernen' : 'Zu den Favoriten'} onClick={() => onChange(!on)}
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${className}`}>
      <Heart size={24} fill={on ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
  )
}
