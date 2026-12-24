import { useEffect, useRef, useState } from 'react'
import { useGeoStore } from '../store/geoStore.js'
import { computeRoute, mapsAvailable } from '../services/mapsService.js'
import { estimateTravel, haversineMeters } from '../utils/distanceCalculator.js'
import { GPS_STATE, ROUTE_REFRESH_INTERVAL, ROUTE_REFRESH_METERS } from '../config/constants.js'

/**
 * Way from the customer to the salon. Asks Google only after a real move, every request counts.
 * Returns { minutes, meters, line } — line is missing while only the estimate is known. null without a position.
 */
export function useTravel(salon, mode) {
  const { gpsState, lat, lng } = useGeoStore()
  const [route, setRoute] = useState(null)
  const last = useRef(null)
  const known = gpsState === GPS_STATE.PRECISE && lat != null && salon?.lat != null

  useEffect(() => {
    if (!known || !mapsAvailable) return
    const prev = last.current
    const moved = prev && haversineMeters(prev.lat, prev.lng, lat, lng)
    if (prev && prev.mode === mode && moved < ROUTE_REFRESH_METERS
      && (moved < 30 || Date.now() - prev.at < ROUTE_REFRESH_INTERVAL)) return

    const request = { lat, lng, mode, at: Date.now() }
    last.current = request
    computeRoute({ lat, lng }, { lat: salon.lat, lng: salon.lng }, mode)
      .then(r => { if (last.current === request) setRoute({ ...r, mode }) })
      .catch(e => { console.error(e); if (last.current === request) setRoute(null) })
  }, [known, lat, lng, mode, salon?.lat, salon?.lng])

  if (!known) return null
  return route?.mode === mode ? route : estimateTravel({ lat, lng }, salon, mode)
}
