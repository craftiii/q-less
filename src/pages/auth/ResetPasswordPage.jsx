import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../services/supabase.js'
import { AuthShell } from '../../components/layout/AuthShell.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    // Supabase sets the session from the URL hash on this page
    supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setReady(true)
    })
  }, [])

  async function handleReset(e) {
    e.preventDefault()
    if (password !== confirm) { setError('Passwörter stimmen nicht überein.'); return }
    if (password.length < 8) { setError('Mindestens 8 Zeichen.'); return }
    setSubmitting(true)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) { setError(error.message); setSubmitting(false) }
    else navigate('/provider', { replace: true })
  }

  if (!ready) return (
    <div className="flex h-full items-center justify-center">
      <Spinner size="lg" />
    </div>
  )

  return (
    <AuthShell title="Neues Passwort">
      <Card className="p-5 text-gray-900">
        <form onSubmit={handleReset} className="space-y-4">
          <div>
            <label className="field-label">Neues Passwort</label>
            <input
              type="password" value={password} onChange={e => setPassword(e.target.value)} required
              className="field"
              placeholder="Mindestens 8 Zeichen"
            />
          </div>
          <div>
            <label className="field-label">Wiederholen</label>
            <input
              type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required
              className="field"
              placeholder="••••••••"
            />
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? <Spinner size="sm" /> : 'Passwort speichern'}
          </Button>
        </form>
      </Card>
    </AuthShell>
  )
}
