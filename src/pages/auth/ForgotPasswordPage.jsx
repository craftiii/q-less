import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { supabase } from '../../services/supabase.js'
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
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) { setError(error.message); setSubmitting(false) }
    else setDone(true)
  }

  return (
    <AuthShell title="Passwort vergessen?" subtitle="Wir schicken dir einen Link zum Zurücksetzen.">
      {done ? (
        <Card className="p-5 text-gray-900 text-center space-y-3">
          <Mail size={36} className="mx-auto text-brand-500" aria-hidden="true" />
          <p className="text-sm text-gray-600">Reset-Link wurde an <strong>{email}</strong> gesendet.</p>
          <Link to="/login"><Button variant="secondary" className="w-full">Zurück zum Login</Button></Link>
        </Card>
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
      <p className="text-center text-sm">
        <Link to="/login" className="font-semibold text-white underline underline-offset-4">Zurück zum Login</Link>
      </p>
    </AuthShell>
  )
}
