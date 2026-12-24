import { useEffect, useState } from 'react'
import { confirmSecondFactor, hasSecondFactor, removeSecondFactor, startSecondFactor } from '../services/authService.js'

/** state: 'loading' | 'off' | 'setup' | 'on' | 'failed'. setup: { id, qr, secret } */
export function useSecondFactor() {
  const [state, setState] = useState('loading')
  const [setup, setSetup] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => { hasSecondFactor().then(on => setState(on ? 'on' : 'off')).catch(() => setState('failed')) }, [])

  async function run(action) {
    setError(null)
    try { await action() } catch (e) { setError(e.message) }
  }
  return {
    state, setup, error,
    start: () => run(async () => { setSetup(await startSecondFactor()); setState('setup') }),
    confirm: async code => { await confirmSecondFactor(code, setup.id); setSetup(null); setState('on') },
    cancel: () => { setSetup(null); setState('off') },
    remove: () => run(async () => { await removeSecondFactor(); setState('off') }),
  }
}
