import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { supabase } from '../../services/supabase.js'
import { AuthShell } from '../../components/layout/AuthShell.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

export default function SignupPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(false)

  async function handleSignup(e) {
    e.preventDefault()
    if (password !== confirm) { setError('Passwörter stimmen nicht überein.'); return }
    if (password.length < 8) { setError('Passwort muss mindestens 8 Zeichen haben.'); return }
    setSubmitting(true)
    setError(null)
    const { error } = await supabase.auth.signUp({ email, password })
    if (error) { setError(error.message); setSubmitting(false) }
    else setDone(true)
  }

  return (
    <AuthShell title="Neues Konto" subtitle="Für deinen Salon">
      {done ? (
        <Card className="p-5 text-gray-900 text-center space-y-3">
          <Mail size={36} className="mx-auto text-brand-500" aria-hidden="true" />
          <p className="font-medium">Bestätigungs-E-Mail gesendet</p>
          <p className="text-sm text-gray-500">Bitte prüfe dein Postfach und klicke den Bestätigungslink. Danach kannst du dich einloggen.</p>
          <Link to="/login"><Button variant="secondary" className="w-full">Zum Login</Button></Link>
        </Card>
      ) : (
        <Card className="p-5 text-gray-900">
          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label className="field-label">E-Mail</label>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)} required
                className="field"
                placeholder="name@example.com"
              />
            </div>
            <div>
              <label className="field-label">Passwort</label>
              <input
                type="password" value={password} onChange={e => setPassword(e.target.value)} required
                className="field"
                placeholder="Mindestens 8 Zeichen"
              />
            </div>
            <div>
              <label className="field-label">Passwort wiederholen</label>
              <input
                type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required
                className="field"
                placeholder="••••••••"
              />
            </div>
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? <Spinner size="sm" /> : 'Konto erstellen'}
            </Button>
          </form>
        </Card>
      )}
      <p className="text-center text-sm text-brand-100">
        Bereits ein Konto? <Link to="/login" className="font-semibold text-white underline underline-offset-4">Einloggen</Link>
      </p>
    </AuthShell>
  )
}
