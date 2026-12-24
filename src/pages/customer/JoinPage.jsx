import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore.js'
import { saveMyCustomer, signUpCustomer } from '../../services/customerService.js'
import { getOrCreateCustomerToken } from '../../utils/qrCodeHelper.js'
import { AuthShell } from '../../components/layout/AuthShell.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { MIN_PASSWORD_LENGTH } from '../../config/constants.js'

/** Voluntary account for customers. Without one, everything works as a guest */
export default function JoinPage() {
  const navigate = useNavigate()
  const { user, role, setRole } = useAuthStore()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))

  if (user && role) return <Navigate to="/me" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      // user without a role: the account exists already, only the profile is missing
      if (!user && !await signUpCustomer(form.email.trim(), form.password)) {
        throw new Error('Bitte bestätige zuerst den Link in der E-Mail, dann kannst du dich einloggen.')
      }
      await saveMyCustomer(form.name, getOrCreateCustomerToken())
      setRole('customer')
      navigate('/me', { replace: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Dein Q-Less-Konto" subtitle="Verlauf und Lieblingsläden an einem Ort">
      <Card className="p-5 text-gray-900">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="join-name" className="field-label">Name</label>
            <input id="join-name" className="field" value={form.name} onChange={set('name')} maxLength={60} autoComplete="given-name" required />
          </div>
          {!user && (
            <>
              <div>
                <label htmlFor="join-email" className="field-label">E-Mail</label>
                <input id="join-email" type="email" className="field" value={form.email} onChange={set('email')} autoComplete="email" required />
              </div>
              <div>
                <label htmlFor="join-password" className="field-label">Passwort (mindestens {MIN_PASSWORD_LENGTH} Zeichen)</label>
                <input id="join-password" type="password" className="field" value={form.password} onChange={set('password')} minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" required />
              </div>
            </>
          )}
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? <Spinner size="sm" /> : 'Konto anlegen'}</Button>
          <p className="text-sm text-gray-600">Der Salon sieht weder deinen Namen noch dein Konto.</p>
        </form>
      </Card>
      {!user && <p className="text-center text-sm text-brand-100">Schon ein Konto? <Link to="/login" className="font-semibold text-white underline underline-offset-4">Einloggen</Link></p>}
    </AuthShell>
  )
}
