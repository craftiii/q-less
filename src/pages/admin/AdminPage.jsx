import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore.js'
import { useProviderStore } from '../../store/providerStore.js'
import { useAdminPortal } from '../../hooks/useAdminPortal.js'
import { licenseState } from '../../utils/license.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { SupportStrip } from '../../components/support/SupportStrip.jsx'
import { InvitesCard } from '../../components/admin/InvitesCard.jsx'
import { SalonLicenseCard } from '../../components/admin/SalonLicenseCard.jsx'
import { SecondFactorCard } from '../../components/admin/SecondFactorCard.jsx'
import { SupportCodeCard } from '../../components/admin/SupportCodeCard.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

/** The admin looks at Q-Less the way others do, with the own salon and the own profile */
function Views() {
  const { role, staffProfile } = useAuthStore()
  const provider = useProviderStore(s => s.provider)
  const own = role === 'admin' && provider
  const views = [
    own && ['/provider', 'Laden', provider.name],
    own && (staffProfile ? ['/staff', 'Angestellter', staffProfile.name] : ['/provider/staff', 'Angestellter', 'Erst im Team auf deiner Karte „Das bin ich“ wählen']),
    ['/me', 'Nutzer', 'Dein eigenes Kundenprofil'],
    own && [`/check-in/${provider.qr_token}`, 'Gast', 'Einreihen ohne Konto'],
  ].filter(Boolean)
  return (
    <Card>
      <h2 className="text-lg font-bold">Q-Less mit anderen Augen</h2>
      <ul className="mt-1 divide-y divide-gray-200">
        {views.map(([to, label, detail]) => (
          <li key={label}>
            <Link to={to} className="flex min-h-14 items-center gap-3">
              <span className="w-28 shrink-0 font-semibold text-brand-700 underline underline-offset-4">{label}</span>
              <span className="min-w-0 text-sm text-gray-600">{detail}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export default function AdminPage() {
  const { support } = useAuthStore()
  const { salons, error, saveLicense, approve, enterSalon } = useAdminPortal()
  const [search, setSearch] = useState('')
  const pending = salons?.filter(s => licenseState(s).pending).length
  const found = salons?.filter(s => [s.name, s.email, s.address].join(' ').toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <AppShell wide>
      <SupportStrip />
      <Header title="Adminportal" />
      <div className="grid flex-1 grid-cols-1 content-start gap-5 px-4 py-5 md:grid-cols-[2fr_3fr]">
        <div className="space-y-4">
          <SupportCodeCard onSubmit={enterSalon} />
          <InvitesCard />
          {!support && <Views />}
          <SecondFactorCard />
        </div>
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Salons {salons && `(${salons.length})`}</h2>
          {pending > 0 && <p className="rounded-2xl bg-ticket-400 px-4 py-3 font-semibold text-brand-900">{pending === 1 ? '1 neuer Salon wartet' : `${pending} neue Salons warten`} auf deine Freigabe.</p>}
          <input type="search" className="field" aria-label="Salon suchen" placeholder="Name, E-Mail oder Ort" value={search} onChange={e => setSearch(e.target.value)} />
          {error && <p className="text-red-700" role="alert">{error}</p>}
          {!salons && !error && <div className="flex justify-center py-8"><Spinner /></div>}
          {found?.map(s => <SalonLicenseCard key={s.id} salon={s} onSave={license => saveLicense(s.id, license)} onApprove={() => approve(s.id)} />)}
          {found?.length === 0 && <p className="py-6 text-center text-gray-500">Kein Salon gefunden.</p>}
        </section>
      </div>
    </AppShell>
  )
}
