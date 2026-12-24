import { useEffect, useState } from 'react'

/** Current time, refreshed regularly so that running bars move */
export function useNow(intervalMs = 5000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}
