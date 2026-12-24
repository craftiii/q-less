const EARTH_RADIUS_M = 6_371_000
const DETOUR = 1.3 // streets are longer than the straight line
const SPEED_M_PER_MIN = { WALKING: 80, DRIVING: 420 } // ~5 km/h and ~25 km/h in town

/** Haversine formula — returns distance in metres */
export function haversineMeters(lat1, lng1, lat2, lng2) {
  const toRad = deg => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/** Estimate without a map service. mode: 'WALKING' | 'DRIVING' */
export function estimateTravel(from, to, mode) {
  const meters = haversineMeters(from.lat, from.lng, to.lat, to.lng) * DETOUR
  return { meters: Math.round(meters), minutes: Math.ceil(meters / SPEED_M_PER_MIN[mode]) }
}

export function distanceLabel(meters) {
  return meters < 1000
    ? `${Math.round(meters / 10) * 10} m`
    : `${(meters / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`
}
