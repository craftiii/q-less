import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../ui/Button.jsx'

export function InviteCodeForm({ code: given, error, onSubmit }) {
  const [code, setCode] = useState(given)
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(code) }} className="space-y-4">
      <div>
        <label htmlFor="invite-code" className="field-label">Dein Einladungscode</label>
        <input id="invite-code" className="field text-center font-mono text-2xl uppercase tracking-widest" value={code} onChange={e => setCode(e.target.value)}
          placeholder="ABCD-2345" maxLength={12} autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
      </div>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <Button type="submit" className="w-full">Weiter</Button>
      <p className="text-sm text-gray-600">Konten gibt es gerade nur mit Einladung. Zum Anstellen brauchst du keins: <Link to="/scan" className="font-semibold text-brand-700 underline underline-offset-4">QR-Code im Laden scannen</Link>.</p>
    </form>
  )
}
