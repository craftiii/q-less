import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { signIn } from '../../services/authService.js'
import { useAuthStore } from '../../store/authStore.js'
import { getLastLogin } from '../../utils/lastLogin.js'
import { loginToEmail } from '../../utils/staffLogin.js'
import { AuthShell } from '../../components/layout/AuthShell.jsx'
import { GoogleLogin } from '../../components/auth/GoogleLogin.jsx'
import { LastUsed } from '../../components/auth/LastUsed.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

export default function LoginPage() {
  const user = useAuthStore(s => s.user)
  const [lastLogin] = useState(getLastLogin)
  const [params] = useSearchParams()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(
    params.get('error') === 'suspended' ? 'Dein Zugang ist gesperrt. Bitte wende dich an deinen Chef.' : null
  )

  async function handleLogin(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try { await signIn(loginToEmail(login), password) } catch (err) { setError(err.message); setSubmitting(false) }
  }

  // AuthLoader knows the person as soon as the login is through
  if (user) return <Navigate to="/" replace />

  return (
    <AuthShell title="Willkommen zurück" subtitle="Ein Login für Kunden, Team und Salon">
      {params.get('deleted') && <p className="rounded-xl bg-white/15 p-3 text-center" role="status">Dein Salon ist gelöscht.</p>}
      <Card className="space-y-4 p-5 text-gray-900">
        <GoogleLogin path="/" lastUsed={lastLogin === 'google'} />
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label htmlFor="login-name" className="field-label">Benutzername oder E-Mail</label>
            <input
              id="login-name"
              type="text" value={login} onChange={e => setLogin(e.target.value)} required
              autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              className="field"
              placeholder="max.schnittpunkt"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="field-label">Passwort</label>
            <input
              id="login-password" autoComplete="current-password"
              type="password" value={password} onChange={e => setPassword(e.target.value)} required
              className="field"
              placeholder="••••••••"
            />
          </div>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <div className="relative">
            {lastLogin === 'email' && <LastUsed />}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? <Spinner size="sm" /> : 'Einloggen'}
            </Button>
          </div>
        </form>
      </Card>
      <div className="flex justify-between text-sm">
        <Link to="/forgot-password" className="inline-flex min-h-11 items-center text-white underline underline-offset-4">Passwort vergessen?</Link>
        <Link to="/join" className="inline-flex min-h-11 items-center text-white underline underline-offset-4">Einladungscode einlösen</Link>
      </div>
    </AuthShell>
  )
}
