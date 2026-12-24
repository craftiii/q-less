import { AppShell } from './AppShell.jsx'
import { LegalLinks } from '../legal/LegalLinks.jsx'
import { Logo } from './Logo.jsx'

/** Frame of all login and password screens */
export function AuthShell({ title, subtitle, children }) {
  return (
    <AppShell tone="dark">
      <div className="flex-1 flex flex-col justify-center gap-6 px-5 py-10">
        <Logo />
        <div className="text-center">
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-brand-100">{subtitle}</p>}
        </div>
        {children}
      </div>
      <LegalLinks className="pb-4 text-brand-100" />
    </AppShell>
  )
}
