import { useEffect, useRef, useState } from 'react'
import { loadMapLibraries, MAP_ID, onMapsDenied } from '../../services/mapsService.js'

function pin(className, text) {
  const el = document.createElement('div')
  el.className = className
  el.textContent = text
  return el
}

/** Google map with the salon, the customer and the way between them */
export function SalonMap({ salon, me, line }) {
  const box = useRef(null)
  const view = useRef(null) // { map, marker, libs }
  const [state, setState] = useState('loading') // loading | ready | error
  const fitted = useRef(false)

  useEffect(() => {
    let gone = false
    const stopListening = onMapsDenied(() => setState('error'))
    loadMapLibraries().then(libs => {
      if (gone) return
      const position = { lat: salon.lat, lng: salon.lng }
      const map = new libs.Map(box.current, {
        center: position, zoom: 15, mapId: MAP_ID, disableDefaultUI: true, zoomControl: true, gestureHandling: 'cooperative',
      })
      const salonMarker = new libs.AdvancedMarkerElement({ map, position, title: salon.name })
      salonMarker.append(pin('rounded-lg bg-ticket-400 px-2.5 py-1 text-sm font-bold text-brand-900 shadow-lg', salon.name))
      view.current = { map, libs, me: null }
      setState('ready')
    }).catch(() => { if (!gone) setState('error') })
    return () => { gone = true; stopListening() }
  }, [salon.lat, salon.lng, salon.name])

  useEffect(() => {
    if (state !== 'ready' || !me) return
    const v = view.current
    if (!v.me) {
      v.me = new v.libs.AdvancedMarkerElement({ map: v.map, title: 'Du' })
      v.me.append(pin('h-5 w-5 rounded-full border-4 border-white bg-blue-600 shadow-lg', ''))
    }
    v.me.position = me
    if (!fitted.current) {
      fitted.current = true
      const bounds = new v.libs.LatLngBounds()
      bounds.extend(me)
      bounds.extend({ lat: salon.lat, lng: salon.lng })
      v.map.fitBounds(bounds, 48)
    }
  }, [state, me?.lat, me?.lng])

  useEffect(() => {
    if (state !== 'ready' || !line) return
    const drawn = line.createPolylines()
    drawn.forEach(p => { p.setOptions({ strokeColor: '#0d5c5f', strokeWeight: 6 }); p.setMap(view.current.map) })
    return () => drawn.forEach(p => p.setMap(null))
  }, [state, line])

  if (state === 'error') return <p className="rounded-xl bg-white/10 p-4 text-sm">Die Karte konnte nicht geladen werden. Die Wegzeit siehst du trotzdem.</p>
  return <div ref={box} className="h-64 w-full overflow-hidden rounded-xl bg-white/10" aria-label={`Karte mit ${salon.name}`} />
}
