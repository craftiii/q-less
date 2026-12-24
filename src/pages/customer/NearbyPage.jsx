import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import { useLocationAllowed } from '../../hooks/useLocationAllowed.js'
import { useNearbySalons } from '../../hooks/useNearbySalons.js'
import { useGeoStore } from '../../store/geoStore.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { LegalLinks } from '../../components/legal/LegalLinks.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { SalonRow } from '../../components/customer/SalonRow.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { GPS_STATE } from '../../config/constants.js'

export default function NearbyPage() {
  const navigate = useNavigate()
  const allowed = useLocationAllowed()
  const [asked, setAsked] = useState(false)
  const enabled = allowed || asked
  useGeolocation(enabled)
  const { gpsState, lat, lng } = useGeoStore()
  const salons = useNearbySalons(lat, lng)

  return (
    <AppShell>
      <Header title="Läden in der Nähe" onBack={() => navigate(-1)} />
      <div className="flex-1 space-y-3 px-4 py-5">
        {lat == null && gpsState === GPS_STATE.OFF && (
          <div className="space-y-4 py-8 text-center">
            <MapPin size={40} className="mx-auto text-brand-500" aria-hidden="true" />
            <p>Dafür brauchen wir deinen Standort. Er wird nur für diese Suche benutzt und nicht gespeichert.</p>
            {asked && <p className="text-sm text-gray-600">Kommt keine Frage vom Handy, ist der Standort für diese Seite gesperrt. Du kannst ihn in den Einstellungen des Browsers freigeben.</p>}
            <Button onClick={() => setAsked(true)}>Standort freigeben</Button>
          </div>
        )}
        {lat == null && gpsState === GPS_STATE.COARSE && <p className="py-8 text-center">Dein Standort ist gerade nicht zu finden. Wir versuchen es weiter.</p>}
        {lat != null && !salons && <div className="flex justify-center py-8"><Spinner /></div>}
        {salons?.length === 0 && <p className="py-8 text-center text-gray-600">Gerade gibt es hier nichts anzuzeigen.</p>}
        {salons?.map(s => <SalonRow key={s.qr_token} salon={s} />)}
        <LegalLinks className="pt-4 text-gray-600" />
      </div>
    </AppShell>
  )
}
