import { useEffect, useState } from 'react'

/** true if this site may already use the location, so nobody has to be asked again */
export function useLocationAllowed() {
  const [allowed, setAllowed] = useState(false)
  useEffect(() => {
    navigator.permissions?.query({ name: 'geolocation' }).then(p => setAllowed(p.state === 'granted')).catch(() => {})
  }, [])
  return allowed
}
