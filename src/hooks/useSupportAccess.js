import { useCallback, useEffect, useState } from 'react'
import { createSupportCode, endSupportAccess, getSupportStatus } from '../services/accessService.js'

const REFRESH = 20_000

/** Owner side: create a code, see who is in, end it */
export function useSupportAccess() {
  const [status, setStatus] = useState(null)
  const [code, setCode] = useState(null) // only known right after creating it
  const [error, setError] = useState(null)

  const reload = useCallback(() => getSupportStatus().then(setStatus).catch(() => setError('Der Support-Zugriff konnte nicht geladen werden.')), [])
  useEffect(() => {
    reload()
    const timer = setInterval(reload, REFRESH)
    return () => clearInterval(timer)
  }, [reload])

  async function run(action) {
    setError(null)
    try { await action() } catch { setError('Das hat nicht geklappt. Bitte noch einmal versuchen.') }
    await reload()
  }

  return {
    status, error,
    code: status?.code_expires_at ? code : null,
    create: () => run(async () => setCode((await createSupportCode()).code)),
    end: () => run(async () => { await endSupportAccess(); setCode(null) }),
  }
}
