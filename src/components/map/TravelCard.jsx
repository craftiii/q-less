import { Car, Footprints, MapPin, Navigation } from 'lucide-react'
import { Button } from '../ui/Button.jsx'
import { SalonMap } from './SalonMap.jsx'
import { mapsAvailable, navigationUrl } from '../../services/mapsService.js'
import { distanceLabel } from '../../utils/distanceCalculator.js'
import { ALERT_THRESHOLD_MIN, GPS_STATE } from '../../config/constants.js'

const MODES = [['WALKING', 'Zu Fuß', Footprints], ['DRIVING', 'Auto', Car]]

/** Way to the salon: map, travel time, when to leave, button into the navigation app */
export function TravelCard({ salon, enabled, onEnable, gpsState, position, travel, mode, onMode, waitMin }) {
  const hasLocation = salon.lat != null
  if (!hasLocation && !salon.address) return null

  const navigate = (
    <a href={navigationUrl(salon, mode)} target="_blank" rel="noreferrer"
      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-5 font-semibold text-brand-900">
      <Navigation size={20} aria-hidden="true" />Navigation starten
    </a>
  )

  if (!hasLocation || !enabled) return (
    <section className="space-y-3 rounded-2xl bg-white/10 p-4">
      <p className="flex gap-3">
        <MapPin size={22} className="shrink-0" aria-hidden="true" />
        <span><strong className="block">{salon.name}</strong>{salon.address}</span>
      </p>
      {hasLocation && (
        <>
          <Button variant="onDark" className="w-full" onClick={onEnable}>{mapsAvailable ? 'Karte und Weg anzeigen' : 'Wegzeit anzeigen'}</Button>
          <p className="text-xs text-brand-100">
            Wir nutzen deinen Standort, solange diese Seite offen ist, und sagen dir, wann du losmusst.
            {mapsAvailable && ' Für Karte und Weg geht er an Google.'}
          </p>
        </>
      )}
      {navigate}
    </section>
  )

  const leaveIn = travel && waitMin != null ? Math.max(0, waitMin - travel.minutes - ALERT_THRESHOLD_MIN) : null
  return (
    <section className="space-y-3 rounded-2xl bg-white/10 p-4">
      <div className="flex gap-2">
        {MODES.map(([key, label, Icon]) => (
          <button key={key} aria-pressed={mode === key} onClick={() => onMode(key)}
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl font-semibold ${mode === key ? 'bg-white text-brand-900' : 'bg-white/15'}`}>
            <Icon size={20} aria-hidden="true" />{label}
          </button>
        ))}
      </div>
      {mapsAvailable && <SalonMap salon={salon} me={position} line={travel?.line} />}
      {travel && (
        <div className="space-y-1">
          <div>
            <p className="text-2xl font-extrabold leading-tight">{travel.minutes} Min. Weg</p>
            <p className="text-sm text-brand-100">{travel.line ? '' : 'geschätzt, '}{distanceLabel(travel.meters)}</p>
          </div>
          {leaveIn != null && <p className="text-lg font-bold text-ticket-400">{leaveIn < 1 ? 'Jetzt losgehen' : `Losgehen in ca. ${leaveIn} Min.`}</p>}
        </div>
      )}
      {gpsState === GPS_STATE.OFF && <p className="text-sm">Dein Standort wird gesucht. Falls nichts passiert, erlaube ihn in den Browser-Einstellungen.</p>}
      {gpsState === GPS_STATE.COARSE && <p className="text-sm text-ticket-200">Dein Standort ist gerade ungenau. Wir benachrichtigen dich nach Zeit.</p>}
      {navigate}
    </section>
  )
}
