import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../../services/supabase.js'
import { loginToEmail } from '../../utils/staffLogin.js'
import { AuthShell } from '../../components/layout/AuthShell.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

export default function LoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(
    params.get('error') === 'suspended' ? 'Dein Zugang ist gesperrt. Bitte wende dich an deinen Chef.' : null
  )

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) navigate('/provider', { replace: true })
      else setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) navigate('/provider', { replace: true })
    })
    return () => subscription.unsubscribe()
  }, [navigate])

  async function handleLogin(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: loginToEmail(login), password })
    if (error) {
      setError(error.code === 'invalid_credentials'
        ? 'Benutzername, E-Mail oder Passwort falsch.'
        : 'Der Login geht gerade nicht. Bitte prüfe deine Internetverbindung und versuch es gleich noch einmal.')
      setSubmitting(false)
    }
  }

  if (loading) return <div className="flex h-full items-center justify-center"><Spinner size="lg" /></div>

  return (
    <AuthShell title="Willkommen zurück" subtitle="Login für Salon, Team und Kunden">
      {params.get('deleted') && <p className="rounded-xl bg-white/15 p-3 text-center" role="status">Dein Salon ist gelöscht.</p>}
      <Card className="p-5 text-gray-900">
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="field-label">Benutzername oder E-Mail</label>
            <input
              type="text" value={login} onChange={e => setLogin(e.target.value)} required
              autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              className="field"
              placeholder="max.schnittpunkt"
            />
          </div>
          <div>
            <label className="field-label">Passwort</label>
            <input
              type="password" value={password} onChange={e => setPassword(e.target.value)} required
              className="field"
              placeholder="••••••••"
            />
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? <Spinner size="sm" /> : 'Einloggen'}
          </Button>
        </form>
      </Card>
      <div className="flex justify-between text-sm">
        <Link to="/forgot-password" className="inline-flex min-h-11 items-center text-white underline underline-offset-4">Passwort vergessen?</Link>
        <Link to="/signup" className="inline-flex min-h-11 items-center text-white underline underline-offset-4">Salon anmelden</Link>
      </div>
      <Link to="/join" className="text-center text-sm text-white underline underline-offset-4">Als Kunde ein Konto anlegen</Link>
    </AuthShell>
  )
}
