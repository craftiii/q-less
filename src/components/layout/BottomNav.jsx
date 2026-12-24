import { Link, useLocation } from 'react-router-dom'
import { CalendarDays, ChartColumn, Scissors, Store, Ticket, User, UsersRound } from 'lucide-react'

const ownerTabs = [
  { to: '/provider',              label: 'Schlange',   icon: Ticket },
  { to: '/provider/appointments', label: 'Termine',    icon: CalendarDays },
  { to: '/provider/catalog',      label: 'Leistungen', icon: Scissors, also: '/provider/library' },
  { to: '/provider/staff',        label: 'Team',       icon: UsersRound, sub: '/provider/staff/' },
  { to: '/provider/settings',     label: 'Salon',      icon: Store, also: '/account', sub: '/provider/stats' },
]

const staffTabs = [
  { to: '/staff',              label: 'Schlange', icon: Ticket },
  { to: '/staff/appointments', label: 'Termine',  icon: CalendarDays },
  { to: '/staff/stats',        label: 'Zahlen',   icon: ChartColumn },
  { to: '/staff/profile',      label: 'Profil',   icon: User },
]

export function BottomNav({ staff = false }) {
  const { pathname } = useLocation()
  return (
    <nav className="bleed sticky bottom-0 z-20 mt-auto bg-white border-t border-gray-200 flex" style={{ '--bleed': '#ffffff' }}>
      {(staff ? staffTabs : ownerTabs).map(({ to, also, sub, label, icon: Icon }) => {
        const active = pathname === to || pathname === also || (sub && pathname.startsWith(sub))
        return (
          <Link
            key={to}
            to={to}
            aria-current={active ? 'page' : undefined}
            className={`flex-1 min-w-0 flex flex-col items-center pt-2 pb-2.5 gap-0.5 text-xs ${
              active ? 'text-brand-700 font-bold' : 'text-gray-500 font-medium'
            }`}
          >
            <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${active ? 'bg-ticket-400' : ''}`}>
              <Icon size={22} aria-hidden="true" />
            </span>
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
