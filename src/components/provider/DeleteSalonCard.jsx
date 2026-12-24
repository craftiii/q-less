import { useState } from 'react'
import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'
import { Spinner } from '../ui/Spinner.jsx'

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Deleting takes three steps on purpose: open, type the name, type the password */
export function DeleteSalonCard({ salonName, keepsLogin, onDelete }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  if (!open) return <Button variant="danger" className="w-full" onClick={() => setOpen(true)}>Salon und Konto löschen</Button>

  function close() { setOpen(false); setName(''); setPassword(''); setError(null) }

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try { await onDelete({ salonName: name, password }) } catch (err) { setError(err.message); setBusy(false) }
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} className="space-y-4">
        <h2 className="text-lg font-bold">{salonName} endgültig löschen?</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
          <li>Team mit Fotos und Logins</li>
          <li>Leistungen, Banner und QR-Code</li>
          <li>Warteschlange und alle Termine, auch die kommenden</li>
          <li>Statistik und Verlauf</li>
          {!keepsLogin && <li>dein Login</li>}
        </ul>
        <p className="font-semibold text-red-700">Das lässt sich nicht rückgängig machen. Wer gerade wartet, verliert seinen Platz.</p>
        <div>
          <label htmlFor="delete-name" className="field-label">Zur Sicherheit: Name des Salons</label>
          <input id="delete-name" className="field" value={name} onChange={e => setName(e.target.value)} placeholder={salonName} autoComplete="off" required />
        </div>
        <div>
          <label htmlFor="delete-password" className="field-label">Dein Passwort</label>
          <input id="delete-password" type="password" className="field" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required />
        </div>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        <Button type="button" variant="secondary" className="w-full" onClick={close} disabled={busy}>Abbrechen</Button>
        <Button type="submit" variant="danger" className="w-full" disabled={busy || !password || !sameName(name, salonName)}>
          {busy ? <Spinner size="sm" /> : 'Endgültig löschen'}
        </Button>
      </form>
    </Card>
  )
}
