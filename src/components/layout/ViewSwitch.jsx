import { Link, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore.js'

const VIEWS = [['/provider', 'Laden'], ['/staff', 'Meine Kunden']]

/** For owners who also serve customers: salon view or own staff view */
export function ViewSwitch() {
  const { pathname } = useLocation()
  const { role, staffProfile } = useAuthStore()
  if (role !== 'admin' || !staffProfile) return null
  return (
    <nav aria-label="Ansicht wechseln" className="mx-4 mt-4 grid grid-cols-2 gap-1 rounded-xl bg-gray-200 p-1">
      {VIEWS.map(([to, label]) => (
        <Link key={to} to={to} aria-current={pathname === to ? 'page' : undefined}
          className={`flex min-h-11 items-center justify-center rounded-lg font-semibold ${pathname === to ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-600'}`}>{label}</Link>
      ))}
    </nav>
  )
}
