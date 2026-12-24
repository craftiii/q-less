import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Heart, Ticket } from 'lucide-react'
import { useAuthStore } from '../../store/authStore.js'
import { useGeoStore } from '../../store/geoStore.js'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import { useLocationAllowed } from '../../hooks/useLocationAllowed.js'
import { useMyCustomer } from '../../hooks/useMyCustomer.js'
import { homePath } from '../../utils/accountMenu.js'
import { formatDateTime } from '../../utils/dateTime.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { LegalLinks } from '../../components/legal/LegalLinks.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { FavoriteButton } from '../../components/customer/FavoriteButton.jsx'
import { InviteFriends } from '../../components/customer/InviteFriends.jsx'
import { NearbyLink } from '../../components/customer/NearbyLink.jsx'
import { QueueUpCard } from '../../components/customer/QueueUpCard.jsx'
import { SalonRow } from '../../components/customer/SalonRow.jsx'
import { UpgradeLinks } from '../../components/customer/UpgradeLinks.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { Toast } from '../../components/ui/Toast.jsx'

function NameForm({ name: stored = '', onSave, label }) {
  const [name, setName] = useState(stored)
  return (
    <form className="flex gap-2" onSubmit={e => { e.preventDefault(); onSave(name) }}>
      <input className="field min-w-0 flex-1" aria-label="Dein Name" placeholder="Dein Name" value={name} onChange={e => setName(e.target.value)} maxLength={60} required />
      <Button type="submit" variant="secondary">{label}</Button>
    </form>
  )
}

/** Everyone with a login can have a customer profile, also owners and staff members */
export default function CustomerProfilePage() {
  const navigate = useNavigate()
  const auth = useAuthStore()
  const { customer, error, save, setFavorite, remove } = useMyCustomer()
  const [toast, setToast] = useState(null)
  useGeolocation(useLocationAllowed())
  const { lat, lng } = useGeoStore()

  async function run(action, message) {
    try { await action(); if (message) setToast(message) } catch (e) { setToast(e.message) }
  }
  async function handleDelete() {
    if (!confirm('Profil, Favoriten und Verlauf wirklich löschen? Das lässt sich nicht rückgängig machen.')) return
    await run(async () => { await remove(); navigate('/login', { replace: true }) })
  }

  return (
    <AppShell>
      {toast && <Toast key={toast} message={toast} onDone={() => setToast(null)} />}
      <Header title={customer ? `Hallo ${customer.name}` : 'Dein Profil'} onBack={auth.role === 'customer' ? undefined : () => navigate(homePath(auth))} />
      <div className="flex-1 space-y-6 px-4 py-5">
        {error && <p className="text-red-700" role="alert">{error}</p>}
        {customer === undefined && !error && <div className="flex justify-center py-10"><Spinner /></div>}
        {customer === null && (
          <Card className="space-y-3">
            <h2 className="text-lg font-bold">Kundenprofil anlegen</h2>
            <p className="text-sm text-gray-600">Mit Verlauf und Lieblingsläden. Der Salon sieht weder deinen Namen noch dein Konto.</p>
            <NameForm label="Anlegen" onSave={name => run(() => save(name))} />
          </Card>
        )}
        {customer && (
          <>
            {customer.active.map(e => (
              <Link key={e.customer_token} to={`/status/${e.customer_token}`} className="flex items-center gap-4 rounded-2xl bg-ticket-400 px-5 py-4 text-brand-900">
                <Ticket size={32} className="shrink-0" aria-hidden="true" />
                <span>
                  <span className="block text-lg font-bold leading-snug">{e.status === 'in_service' ? 'Du bist dran!' : 'Deine Wartemarke'}</span>
                  <span className="block text-sm">{e.salon}, {e.service}</span>
                </span>
              </Link>
            ))}

            <QueueUpCard />

            <NearbyLink lat={lat} lng={lng} className="border border-gray-300 bg-white text-brand-700" />

            <section className="space-y-2">
              <h2 className="text-lg font-bold">Lieblingsläden</h2>
              {customer.favorites.map(s => (
                <SalonRow key={s.qr_token} salon={s} action={<FavoriteButton on onChange={on => run(() => setFavorite(s.qr_token, on))} className="mr-1 text-red-600" />} />
              ))}
              {customer.favorites.length === 0 && <p className="flex gap-2 text-gray-600"><Heart size={20} className="mt-0.5 shrink-0" aria-hidden="true" /><span>Tippe bei einem Laden auf das Herz, dann siehst du hier, wie voll es dort ist. <Link to="/salons" className="font-semibold text-brand-700 underline underline-offset-4">Laden suchen</Link></span></p>}
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold">Deine Besuche</h2>
              {customer.history.length === 0 && <p className="text-gray-600">Noch keine Besuche.</p>}
              {customer.history.map(h => (
                <Card key={h.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{h.service}</span>
                    <span className="block text-sm text-gray-500">{h.salon}{h.staff && `, bei ${h.staff}`}</span>
                    <span className="block text-sm text-gray-500">{formatDateTime(h.at)}</span>
                  </span>
                  <Link to={`/check-in/${h.qr_token}`} className="row-action shrink-0">Wieder hin</Link>
                  <FavoriteButton on={customer.favorites.some(f => f.qr_token === h.qr_token)} onChange={on => run(() => setFavorite(h.qr_token, on))} className="-ml-3 -mr-3 text-red-600" />
                </Card>
              ))}
            </section>

            <InviteFriends />

            {auth.role === 'customer' && <UpgradeLinks />}

            <section className="space-y-3">
              <h2 className="text-lg font-bold">Dein Konto</h2>
              <NameForm key={customer.name} name={customer.name} label="Ändern" onSave={name => run(() => save(name), 'Gespeichert')} />
              <Button variant="danger" className="w-full" onClick={handleDelete}>Profil löschen</Button>
            </section>
          </>
        )}
        <LegalLinks className="text-gray-600" />
      </div>
    </AppShell>
  )
}
