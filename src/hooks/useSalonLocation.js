import { useState } from 'react'
import { geocode, mapsAvailable } from '../services/mapsService.js'

const here = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) { reject(new Error('Dieses Gerät kennt seinen Standort nicht.')); return }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => coords.accuracy > 100
      ? reject(new Error('Der Standort ist gerade zu ungenau. Am besten mit dem Handy im Salon versuchen.'))
      : resolve({ lat: coords.latitude, lng: coords.longitude }),
    () => reject(new Error('Der Standort ist nicht freigegeben oder nicht verfügbar.')),
    { enableHighAccuracy: true, timeout: 15_000 },
  )
})

/** Finds out where the salon is: from its address (Google) or from the device standing in it */
export function useSalonLocation(onFound) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function run(find) {
    setBusy(true)
    setError(null)
    try {
      await onFound(await find())
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  return {
    busy, error,
    canSearchAddress: mapsAvailable,
    fromAddress: address => run(async () => {
      const found = await geocode(address)
      if (!found) throw new Error('Diese Adresse findet Google nicht.')
      return found
    }),
    fromHere: () => run(here),
  }
}
