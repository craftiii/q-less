const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
export const MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID'
export const mapsAvailable = Boolean(KEY)

const DENIED = 'qless-maps-denied'
let loading = null

/** Google rejects a key only after the map is on screen. Returns a function to stop listening */
export function onMapsDenied(callback) {
  window.addEventListener(DENIED, callback)
  return () => window.removeEventListener(DENIED, callback)
}

/** Loads Google Maps once. Nothing is sent to Google before the first call */
function loadGoogleMaps() {
  loading ??= new Promise((resolve, reject) => {
    const fail = () => { loading = null; reject(new Error('Die Karte konnte nicht geladen werden.')) }
    window.__qlessMapsReady = () => resolve(window.google.maps)
    window.gm_authFailure = () => window.dispatchEvent(new Event(DENIED))
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({
      key: KEY, v: 'weekly', loading: 'async', language: 'de', region: 'DE', callback: '__qlessMapsReady',
    })}`
    script.async = true
    script.onerror = fail
    document.head.append(script)
  })
  return loading
}

async function library(name) {
  if (!mapsAvailable) throw new Error('Google Maps ist nicht eingerichtet.')
  const maps = await loadGoogleMaps()
  return maps.importLibrary(name)
}

export async function loadMapLibraries() {
  const [{ Map }, { AdvancedMarkerElement }, { LatLngBounds }] =
    await Promise.all([library('maps'), library('marker'), library('core')])
  return { Map, AdvancedMarkerElement, LatLngBounds }
}

/** { lat, lng } of an address, null if Google does not find it */
export async function geocode(address) {
  const { Geocoder } = await library('geocoding')
  try {
    const { results } = await new Geocoder().geocode({ address, region: 'DE' })
    return results[0]?.geometry.location.toJSON() ?? null
  } catch (e) {
    if (e.code === 'ZERO_RESULTS') return null
    throw e
  }
}

/** mode: 'WALKING' | 'DRIVING' */
export async function computeRoute(origin, destination, mode) {
  const { Route } = await library('routes')
  const { routes } = await Route.computeRoutes({
    origin, destination, travelMode: mode, fields: ['durationMillis', 'distanceMeters', 'path'],
  })
  if (!routes?.length) throw new Error('Kein Weg gefunden.')
  return { minutes: Math.ceil(routes[0].durationMillis / 60_000), meters: routes[0].distanceMeters, line: routes[0] }
}

/** Opens turn-by-turn navigation in the maps app. Needs no API key */
export function navigationUrl(salon, mode) {
  const destination = salon.lat != null ? `${salon.lat},${salon.lng}` : `${salon.name}, ${salon.address}`
  return `https://www.google.com/maps/dir/?${new URLSearchParams({
    api: '1', destination, travelmode: mode.toLowerCase(), dir_action: 'navigate',
  })}`
}
