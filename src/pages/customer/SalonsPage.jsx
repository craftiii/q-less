import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGeoStore } from '../../store/geoStore.js'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import { useLocationAllowed } from '../../hooks/useLocationAllowed.js'
import { useMyCustomer } from '../../hooks/useMyCustomer.js'
import { useSalonSearch } from '../../hooks/useSalonSearch.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { FavoriteButton } from '../../components/customer/FavoriteButton.jsx'
import { NearbyLink } from '../../components/customer/NearbyLink.jsx'
import { SalonRow } from '../../components/customer/SalonRow.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { SALON_SEARCH_MIN } from '../../config/constants.js'

/** Pick a salon without its QR code: search, favourites, salons visited before */
export default function SalonsPage() {
  const navigate = useNavigate()
  const { customer, setFavorite } = useMyCustomer()
  const [query, setQuery] = useState('')
  const [failed, setFailed] = useState(false)
  const { hits, error } = useSalonSearch(query)
  useGeolocation(useLocationAllowed())
  const { lat, lng } = useGeoStore()

  const favorites = customer?.favorites ?? []
  const isFavorite = qrToken => favorites.some(f => f.qr_token === qrToken)
  const visited = customer?.visited ?? []

  function change(qrToken, on) {
    setFailed(false)
    setFavorite(qrToken, on).catch(e => { console.error(e); setFailed(true) })
  }
  const row = s => (
    <SalonRow key={s.qr_token} salon={s} to={`/check-in/${s.qr_token}`}
      action={customer && <FavoriteButton on={isFavorite(s.qr_token)} onChange={on => change(s.qr_token, on)} className="mr-1 text-red-600" />} />
  )

  return (
    <AppShell>
      <Header title="Laden auswählen" onBack={() => navigate('/me')} />
      <div className="flex-1 space-y-5 px-4 py-5">
        <div>
          <label htmlFor="salon-search" className="field-label">Name oder Ort</label>
          <input id="salon-search" type="search" className="field" value={query} onChange={e => setQuery(e.target.value)}
            placeholder={`Mindestens ${SALON_SEARCH_MIN} Buchstaben`} autoComplete="off" />
        </div>
        {(error || failed) && <p className="text-red-700" role="alert">Das hat nicht geklappt. Bitte noch einmal versuchen.</p>}
        {hits ? (
          <section className="space-y-2" aria-live="polite">
            {hits.map(row)}
            {hits.length === 0 && <p className="py-4 text-center text-gray-600">Kein Laden gefunden. Vielleicht ist er noch nicht bei Q-Less.</p>}
          </section>
        ) : (
          <>
            <NearbyLink lat={lat} lng={lng} className="border border-gray-300 bg-white text-brand-700" />
            {customer === undefined && <div className="flex justify-center py-6"><Spinner /></div>}
            {favorites.length > 0 && <section className="space-y-2"><h2 className="text-lg font-bold">Lieblingsläden</h2>{favorites.map(row)}</section>}
            {visited.length > 0 && <section className="space-y-2"><h2 className="text-lg font-bold">Zuletzt besucht</h2>{visited.map(row)}</section>}
          </>
        )}
      </div>
    </AppShell>
  )
}
