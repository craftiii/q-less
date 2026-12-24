import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore.js'
import { signOut, signUp } from '../../services/authService.js'
import { saveMyCustomer } from '../../services/customerService.js'
import { useInviteGate } from '../../hooks/useInviteGate.js'
import { homePath } from '../../utils/accountMenu.js'
import { getOrCreateCustomerToken } from '../../utils/qrCodeHelper.js'
import { AuthShell } from '../../components/layout/AuthShell.jsx'
import { CheckMailbox } from '../../components/auth/CheckMailbox.jsx'
import { InviteCodeForm } from '../../components/auth/InviteCodeForm.jsx'
import { GoogleLogin } from '../../components/auth/GoogleLogin.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { MIN_PASSWORD_LENGTH } from '../../config/constants.js'

/** One sign-up for everyone, at the moment only with an invite code. Salon and job come later in the profile. Without an account, everything works as a guest */
export default function JoinPage() {
  const navigate = useNavigate()
  const auth = useAuthStore()
  const { user, role, setRole } = auth
  const gate = useInviteGate(user?.id)
  const path = `/join${gate.code && `?code=${encodeURIComponent(gate.code)}`}`
  const [form, setForm] = useState({ name: user?.user_metadata?.given_name ?? user?.user_metadata?.full_name?.split(' ')[0] ?? '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(false)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))

  if (user && role) return <Navigate to={homePath(auth)} replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      // user without a role: the account exists already, only the profile is missing
      if (!user && !await signUp(form.email.trim(), form.password, path)) { setDone(true); return }
      await saveMyCustomer(form.name, getOrCreateCustomerToken(), gate.code)
      setRole('customer')
      navigate('/me', { replace: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  if (done) return (
    <AuthShell title="Dein Q-Less-Konto">
      <CheckMailbox title="Schau in dein Postfach">Klick auf den Link in der E-Mail, dann geht es weiter. Nichts angekommen? Dann schau im Spam nach, oder du hast schon ein Konto.</CheckMailbox>
    </AuthShell>
  )

  const other = user
    ? <button onClick={signOut} className="mx-auto min-h-11 text-sm font-semibold text-white underline underline-offset-4">Abmelden</button>
    : <p className="text-center text-sm text-brand-100">Schon ein Konto? <Link to="/login" className="font-semibold text-white underline underline-offset-4">Einloggen</Link></p>

  if (!gate.open) return (
    <AuthShell title="Willkommen bei Q-Less">
      <Card className="p-5 text-gray-900">
        {gate.open === null ? <div className="flex justify-center py-8"><Spinner /></div> : <InviteCodeForm key={gate.code} code={gate.code} error={gate.error} onSubmit={gate.submit} />}
      </Card>
      {other}
    </AuthShell>
  )

  return (
    <AuthShell title="Dein Q-Less-Konto" subtitle="Verlauf und Lieblingsläden an einem Ort">
      <Card className="space-y-4 p-5 text-gray-900">
        {!user && <GoogleLogin path={path} />}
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
          <p className="text-sm text-gray-600">Läden sehen weder deinen Namen noch dein Konto. Hast du selbst einen Salon oder arbeitest in einem? Das wählst du danach in deinem Profil.</p>
        </form>
      </Card>
      {other}
    </AuthShell>
  )
}
