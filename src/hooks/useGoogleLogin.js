import { useEffect, useState } from 'react'
import { isGoogleReady, signInWithGoogle } from '../services/authService.js'

/** ready: null while unknown. start(path) leaves the page */
export function useGoogleLogin() {
  const [ready, setReady] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  useEffect(() => { isGoogleReady().then(setReady) }, [])

  // Coming back from Google with the back button shows the page as it was left
  useEffect(() => {
    const wake = e => { if (e.persisted) setBusy(false) }
    window.addEventListener('pageshow', wake)
    return () => window.removeEventListener('pageshow', wake)
  }, [])

  async function start(path) {
    setBusy(true)
    setError(null)
    try { await signInWithGoogle(path) } catch (e) { setError(e.message); setBusy(false) }
  }
  return { ready, busy, error, start }
}
