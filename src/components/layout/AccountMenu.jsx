import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { CircleUser, LogOut } from 'lucide-react'
import { LegalLinks } from '../legal/LegalLinks.jsx'
import { signOut } from '../../services/authService.js'

const ITEM = 'flex min-h-12 w-full items-center gap-2 px-4 text-left font-semibold hover:bg-gray-50'

/** On every page of owner, staff and admin, so that nobody has to look for the way out */
export function AccountMenu({ title, label, links }) {
  const { pathname } = useLocation()
  // Where the open menu sits. The header clips its content, so the menu is drawn outside of it
  const [place, setPlace] = useState(null)
  const open = place !== null
  const close = () => setPlace(null)

  function toggle(e) {
    const box = e.currentTarget.getBoundingClientRect()
    setPlace(open ? null : { top: box.bottom + 4, right: document.documentElement.clientWidth - box.right })
  }

  useEffect(() => {
    if (!open) return
    const onKey = e => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', close) }
  }, [open])

  return (
    <>
      <button className="-mr-2.5 flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/15" aria-label="Konto und Abmelden" aria-expanded={open} onClick={toggle}>
        <CircleUser size={26} aria-hidden="true" />
      </button>
      {open && createPortal(
        <>
          <div className="fixed inset-0 z-30" onClick={close} />
          <div style={place} className="fixed z-40 w-64 overflow-hidden rounded-2xl border border-gray-200 bg-white text-gray-900 shadow-lg">
            <div className="border-b border-gray-200 px-4 py-3">
              <p className="break-words font-bold leading-snug">{title}</p>
              <p className="text-sm text-gray-500">{label}</p>
            </div>
            <nav aria-label="Konto">
              {links.map(([to, text]) => (
                <Link key={to} to={to} onClick={close} aria-current={pathname === to ? 'page' : undefined}
                  className={`${ITEM} ${pathname === to ? 'bg-brand-50 text-brand-700' : ''}`}>{text}</Link>
              ))}
            </nav>
            <button onClick={signOut} className={`${ITEM} border-t border-gray-200 text-red-700`}>
              <LogOut size={18} aria-hidden="true" />Abmelden
            </button>
            <LegalLinks className="border-t border-gray-200 text-gray-600" />
          </div>
        </>, document.body
      )}
    </>
  )
}
