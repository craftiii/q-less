import { useEffect, useState } from 'react'
import { getSalonsNearby } from '../services/customerService.js'

// About 100 m: exact enough for a list, and the server never learns the exact spot
const coarse = degrees => degrees == null ? null : Math.round(degrees * 1000) / 1000

/** Salons close to this position. null while unknown, [] if there are fewer than two */
export function useNearbySalons(lat, lng) {
  const [salons, setSalons] = useState(null)
  const near = [coarse(lat), coarse(lng)]
  useEffect(() => {
    if (near[0] == null || near[1] == null) { setSalons(null); return }
    let stale = false
    getSalonsNearby(...near).then(list => { if (!stale) setSalons(list) }).catch(e => { console.error(e); if (!stale) setSalons([]) })
    return () => { stale = true }
  }, near)
  return salons
}
