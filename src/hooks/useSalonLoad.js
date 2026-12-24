import { useEffect, useState } from 'react'
import { getSalonLoad } from '../services/queueService.js'
import { QUEUE_REFRESH_INTERVAL } from '../config/constants.js'

/** How busy the salon is right now, per staff member. null until loaded */
export function useSalonLoad(providerId) {
  const [load, setLoad] = useState(null)
  useEffect(() => {
    if (!providerId) return
    const refresh = () => getSalonLoad(providerId).then(setLoad).catch(console.error)
    refresh()
    const timer = setInterval(refresh, QUEUE_REFRESH_INTERVAL)
    return () => clearInterval(timer)
  }, [providerId])
  return load
}
