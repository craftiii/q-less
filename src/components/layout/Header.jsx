import { ArrowLeft } from 'lucide-react'
import { useAuthStore } from '../../store/authStore.js'
import { accountMenu } from '../../utils/accountMenu.js'
import { AccountMenu } from './AccountMenu.jsx'
import { LogoutButton } from './LogoutButton.jsx'

export function Header({ title, action, onBack }) {
  const auth = useAuthStore()
  const menu = accountMenu(auth)
  return (
    <header
      className="bleed sticky top-0 z-20 bg-brand-700 text-white px-4 min-h-16 flex items-center justify-between gap-3"
      style={{ '--bleed': '#083c3f' }}
    >
      <div className="flex items-center gap-1 min-w-0">
        {onBack && (
          <button onClick={onBack} className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/15" aria-label="Zurück">
            <ArrowLeft size={24} />
          </button>
        )}
        <h1 className="text-xl font-bold truncate">{title}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {action}
        {menu ? <AccountMenu {...menu} /> : auth.user && <LogoutButton />}
      </div>
    </header>
  )
}
