import { useEffect, useState } from 'react'
import { getHistory, getStats } from '../services/statsService.js'

/** Runs load() whenever key changes. Keeps the old data on screen while loading */
function useLoaded(load, key) {
  const [state, setState] = useState({ data: null, loading: true, error: false })
  useEffect(() => {
    let stale = false
    setState(s => ({ ...s, loading: true, error: false }))
    load().then(
      data => { if (!stale) setState({ data, loading: false, error: false }) },
      e => { console.error(e); if (!stale) setState({ data: null, loading: false, error: true }) },
    )
    return () => { stale = true }
  }, [key])
  return state
}

export function useStats(providerId, { from, to, staffId = null }, refreshKey = 0) {
  return useLoaded(() => getStats(providerId, { from, to, staffId }), [providerId, from, to, staffId, refreshKey].join())
}

export function useHistory(providerId, day, staffId = null) {
  return useLoaded(() => getHistory(providerId, day, staffId), [providerId, day, staffId].join())
}
