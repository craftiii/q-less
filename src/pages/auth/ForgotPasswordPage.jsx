import { useState } from 'react'
import { Link } from 'react-router-dom'
import { sendPasswordLink } from '../../services/authService.js'
import { CheckMailbox } from '../../components/auth/CheckMailbox.jsx'
import { AuthShell } from '../../components/layout/AuthShell.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try { await sendPasswordLink(email); setDone(true) } catch (err) { setError(err.message); setSubmitting(false) }
  }

  return (
    <AuthShell title="Passwort vergessen?" subtitle="Wir schicken dir einen Link zum Zurücksetzen.">
      {done ? (
        <CheckMailbox title="Schau in dein Postfach">Falls es zu <strong>{email}</strong> ein Konto gibt, ist der Link unterwegs. Angestellte bekommen ein neues Passwort vom Chef.</CheckMailbox>
      ) : (
        <Card className="p-5 text-gray-900">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="field-label">E-Mail</label>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)} required
                className="field"
                placeholder="name@example.com"
              />
            </div>
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? <Spinner size="sm" /> : 'Reset-Link senden'}
            </Button>
          </form>
        </Card>
      )}
      {!done && <p className="text-center text-sm">
        <Link to="/login" className="font-semibold text-white underline underline-offset-4">Zurück zum Login</Link>
      </p>}
    </AuthShell>
  )
}
