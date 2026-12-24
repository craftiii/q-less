import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { setPassword as savePassword } from '../../services/authService.js'
import { useAuthStore } from '../../store/authStore.js'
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
  const recovery = useAuthStore(s => s.recovery)

  async function handleReset(e) {
    e.preventDefault()
    if (password !== confirm) { setError('Passwörter stimmen nicht überein.'); return }
    if (password.length < 8) { setError('Mindestens 8 Zeichen.'); return }
    setSubmitting(true)
    try {
      await savePassword(password)
      navigate('/', { replace: true })
    } catch (err) { setError(err.message); setSubmitting(false) }
  }

  // Only with a fresh link from the e-mail, not for everyone who finds an open session
  if (!recovery) return <Navigate to="/forgot-password" replace />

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
