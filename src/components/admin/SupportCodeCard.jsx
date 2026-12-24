import { useState } from 'react'
import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'
import { Spinner } from '../ui/Spinner.jsx'

export function SupportCodeCard({ onSubmit }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try { await onSubmit(code) } catch (err) { setError(err.message); setBusy(false) }
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} className="space-y-3">
        <label htmlFor="support-code" className="block text-lg font-bold">Einem Salon helfen</label>
        <p className="text-sm text-gray-600">Der Chef erzeugt den Code unter „Salon“, „Hilfe vom Support“. Du bekommst damit 60 Minuten vollen Zugriff auf seinen Salon.</p>
        <input id="support-code" className="field text-center font-mono text-2xl uppercase tracking-widest" value={code} onChange={e => setCode(e.target.value)}
          placeholder="ABCD-2345" maxLength={12} autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? <Spinner size="sm" /> : 'Salon öffnen'}</Button>
      </form>
    </Card>
  )
}
