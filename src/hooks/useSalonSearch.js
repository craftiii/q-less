import { useEffect, useState } from 'react'
import { searchSalons } from '../services/customerService.js'
import { SALON_SEARCH_MIN } from '../config/constants.js'

/** hits is null as long as nothing is searched */
export function useSalonSearch(query) {
  const [result, setResult] = useState({ hits: null, error: false })
  const text = query.trim()
  useEffect(() => {
    if (text.length < SALON_SEARCH_MIN) { setResult({ hits: null, error: false }); return }
    let stale = false
    const timer = setTimeout(() => {
      searchSalons(text)
        .then(hits => { if (!stale) setResult({ hits, error: false }) })
        .catch(e => { console.error(e); if (!stale) setResult({ hits: null, error: true }) })
    }, 300)
    return () => { stale = true; clearTimeout(timer) }
  }, [text])
  return result
}
