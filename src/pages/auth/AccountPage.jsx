import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../services/supabase.js'
import { deleteMySalon, signOut } from '../../services/authService.js'
import { useAuthStore } from '../../store/authStore.js'
import { useProviderStore } from '../../store/providerStore.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { DeleteSalonCard } from '../../components/provider/DeleteSalonCard.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

function Section({ title, children }) {
  return (
    <div className="space-y-2">
      <p className="section-label px-1">{title}</p>
      {children}
    </div>
  )
}

export default function AccountPage() {
  const navigate = useNavigate()
  const { user, support, isPlatformAdmin } = useAuthStore()
  const provider = useProviderStore(s => s.provider)
  const [newEmail, setNewEmail] = useState('')
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [emailMsg, setEmailMsg] = useState(null)
  const [pwMsg, setPwMsg] = useState(null)
  const [saving, setSaving] = useState(false)

  async function handleEmailChange(e) {
    e.preventDefault()
    setSaving(true)
    const { error } = await supabase.auth.updateUser({ email: newEmail })
    setEmailMsg(error ? { ok: false, text: error.message } : { ok: true, text: 'Bestätigungs-E-Mail gesendet.' })
    setSaving(false)
    setNewEmail('')
  }

  async function handlePasswordChange(e) {
    e.preventDefault()
    if (newPw !== confirmPw) { setPwMsg({ ok: false, text: 'Passwörter stimmen nicht überein.' }); return }
    if (newPw.length < 8) { setPwMsg({ ok: false, text: 'Mindestens 8 Zeichen.' }); return }
    setSaving(true)
    // Re-authenticate first
    const { error: authErr } = await supabase.auth.signInWithPassword({ email: user.email, password: currentPw })
    if (authErr) { setPwMsg({ ok: false, text: 'Aktuelles Passwort falsch.' }); setSaving(false); return }
    const { error } = await supabase.auth.updateUser({ password: newPw })
    setPwMsg(error ? { ok: false, text: error.message } : { ok: true, text: 'Passwort geändert.' })
    setSaving(false)
    setCurrentPw(''); setNewPw(''); setConfirmPw('')
  }

  async function handleLogout() {
    await signOut()
    navigate('/login', { replace: true })
  }

  async function handleDelete(input) {
    await deleteMySalon({ user, ...input })
    window.location.replace('/login?deleted=1') // full load, nothing of the salon stays in memory
  }

  return (
    <AppShell>
      <Header title="Konto" onBack={() => navigate('/provider/settings')} />
      <div className="flex-1 p-4 space-y-6">

        <Section title="Aktuelle E-Mail">
          <Card>
            <p className="break-all">{user?.email}</p>
          </Card>
        </Section>

        <Section title="E-Mail ändern">
          <Card>
            <form onSubmit={handleEmailChange} className="space-y-3">
              <input
                type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} required
                className="field"
                placeholder="Neue E-Mail-Adresse"
              />
              {emailMsg && <p className={`text-sm ${emailMsg.ok ? 'text-green-700' : 'text-red-700'}`}>{emailMsg.text}</p>}
              <Button type="submit" variant="secondary" className="w-full" disabled={saving}>
                E-Mail ändern
              </Button>
            </form>
          </Card>
        </Section>

        <Section title="Passwort ändern">
          <Card>
            <form onSubmit={handlePasswordChange} className="space-y-3">
              <input
                type="password" value={currentPw} onChange={e => setCurrentPw(e.target.value)} required
                className="field"
                placeholder="Aktuelles Passwort"
              />
              <input
                type="password" value={newPw} onChange={e => setNewPw(e.target.value)} required
                className="field"
                placeholder="Neues Passwort (min. 8 Zeichen)"
              />
              <input
                type="password" value={confirmPw} onChange={e => setConfirmPw(e.target.value)} required
                className="field"
                placeholder="Wiederholen"
              />
              {pwMsg && <p className={`text-sm ${pwMsg.ok ? 'text-green-700' : 'text-red-700'}`}>{pwMsg.text}</p>}
              <Button type="submit" variant="secondary" className="w-full" disabled={saving}>
                {saving ? <Spinner size="sm" /> : 'Passwort ändern'}
              </Button>
            </form>
          </Card>
        </Section>

        <Section title="Sitzung">
          <Button variant="secondary" className="w-full" onClick={handleLogout}>
            Abmelden
          </Button>
        </Section>

        {!support && provider && (
          <Section title="Salon und Konto löschen">
            <DeleteSalonCard salonName={provider.name} keepsLogin={isPlatformAdmin} onDelete={handleDelete} />
          </Section>
        )}

      </div>
      <BottomNav />
    </AppShell>
  )
}
