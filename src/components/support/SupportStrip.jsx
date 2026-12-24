import { useNow } from '../../hooks/useNow.js'
import { useEffect } from 'react'
import { LifeBuoy } from 'lucide-react'
import { endSupportAccess } from '../../services/accessService.js'
import { useAuthStore } from '../../store/authStore.js'
import { useProviderStore } from '../../store/providerStore.js'

// A full page load: nothing of the salon may stay in memory
const leave = () => window.location.assign('/admin')

/** Shown on every salon screen while the platform admin is in there with a support code */
export function SupportStrip() {
  const support = useAuthStore(s => s.support)
  const name = useProviderStore(s => s.provider?.name)
  const now = useNow(10_000)
  const minutes = support ? Math.ceil((new Date(support.expires_at) - now) / 60_000) : null

  useEffect(() => { if (minutes !== null && minutes <= 0) leave() }, [minutes])

  if (!support) return null
  return (
    <div className="flex min-h-11 items-center gap-2 bg-ticket-400 px-4 text-sm font-semibold text-brand-900">
      <LifeBuoy size={18} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">Noch {minutes} Min. Support bei {name}</span>
      <button className="ml-auto min-h-11 shrink-0 px-2 underline underline-offset-4" onClick={() => endSupportAccess().finally(leave)}>Beenden</button>
    </div>
  )
}
