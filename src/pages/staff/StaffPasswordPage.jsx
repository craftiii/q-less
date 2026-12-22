import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore.js'
import { changeMyStaffPassword } from '../../services/staffService.js'
import { MIN_PASSWORD_LENGTH } from '../../config/constants.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

const INPUT = 'w-full rounded-xl border border-gray-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

export default function StaffPasswordPage() {
  const navigate = useNavigate()
  const { staffProfile, setStaffProfile } = useAuthStore()
  const firstLogin = staffProfile?.must_change_password
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    if (password !== confirm) { setError('Die Passwörter stimmen nicht überein.'); return }
    setSaving(true)
    setError(null)
    try {
      await changeMyStaffPassword(password)
      setStaffProfile({ ...staffProfile, must_change_password: false })
      navigate('/staff', { replace: true })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <AppShell>
      <div className="flex-1 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6">
          <div className="text-center">
            <h1 className="text-xl font-bold">{firstLogin ? `Hallo ${staffProfile.name}!` : 'Passwort ändern'}</h1>
            {firstLogin && <p className="text-sm text-gray-500 mt-1">Vergib jetzt dein eigenes Passwort.</p>}
          </div>
          <Card>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="new-password" className="block text-sm font-medium text-gray-700 mb-1">Neues Passwort</label>
                <input id="new-password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH}
                  value={password} onChange={e => setPassword(e.target.value)} className={INPUT}
                  placeholder={`Mindestens ${MIN_PASSWORD_LENGTH} Zeichen`} />
              </div>
              <div>
                <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-700 mb-1">Wiederholen</label>
                <input id="confirm-password" type="password" autoComplete="new-password" required
                  value={confirm} onChange={e => setConfirm(e.target.value)} className={INPUT} />
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? <Spinner size="sm" /> : 'Passwort speichern'}
              </Button>
              {!firstLogin && (
                <Button type="button" variant="secondary" className="w-full" onClick={() => navigate('/staff/profile')}>
                  Abbrechen
                </Button>
              )}
            </form>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}
