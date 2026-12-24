import { useState } from 'react'
import { Button } from '../ui/Button.jsx'
import { Spinner } from '../ui/Spinner.jsx'

/** Six digits from the authenticator app */
export function CodeForm({ label, onSubmit }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try { await onSubmit(code) } catch (err) { setError(err.message); setBusy(false); setCode('') }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="second-factor" className="field-label">6-stelliger Code aus der App</label>
        <input id="second-factor" className="field text-center text-2xl tracking-[0.3em]" value={code} onChange={e => setCode(e.target.value)}
          inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required />
      </div>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{busy ? <Spinner size="sm" /> : label}</Button>
    </form>
  )
}
