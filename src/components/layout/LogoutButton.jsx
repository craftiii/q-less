import { LogOut } from 'lucide-react'
import { signOut } from '../../services/authService.js'

/** For the right side of the Header */
export function LogoutButton() {
  return (
    <button onClick={signOut} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2.5 -mr-2.5 text-sm font-semibold hover:bg-white/15">
      <LogOut size={18} aria-hidden="true" />Abmelden
    </button>
  )
}
