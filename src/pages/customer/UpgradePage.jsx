import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore.js'
import { redeemStaffCode } from '../../services/staffService.js'
import { homePath } from '../../utils/accountMenu.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { FeatureList } from '../../components/customer/FeatureList.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

function StaffCodeForm({ onDone }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try { onDone(await redeemStaffCode(code)) } catch (err) { setError(err.message); setBusy(false) }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="staff-code" className="field-label">Code von deinem Chef</label>
        <input id="staff-code" className="field text-center font-mono text-2xl uppercase tracking-widest" value={code} onChange={e => setCode(e.target.value)}
          maxLength={9} placeholder="ABCD-EFGH" autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} required />
        <p className="mt-2 text-sm text-gray-600">Dein Chef erzeugt ihn im Team auf deiner Karte. Er sieht danach nur, was du in deinem Mitarbeiterprofil zeigst, nicht deine E-Mail und nicht deine Besuche.</p>
      </div>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{busy ? <Spinner size="sm" /> : 'Zum Team dazu'}</Button>
    </form>
  )
}

/** From customer to staff member (/upgrade/team) or salon owner (/upgrade/salon) */
export default function UpgradePage() {
  const { target } = useParams()
  const navigate = useNavigate()
  const auth = useAuthStore()
  const [joined, setJoined] = useState(null)

  if (auth.role !== 'customer' || !['team', 'salon'].includes(target)) return <Navigate to={homePath(auth)} replace />

  return (
    <AppShell>
      <Header title={target === 'team' ? 'Ins Team' : 'Eigener Salon'} onBack={joined ? undefined : () => navigate('/me')} />
      <div className="flex-1 space-y-4 px-4 py-5">
        {joined && <p className="rounded-2xl bg-ticket-400 px-4 py-3 text-lg font-bold text-brand-900" role="status">Willkommen im Team von {joined.salon}!</p>}
        <Card className="space-y-4">
          <h2 className="text-lg font-bold">{joined ? 'Das kannst du jetzt' : 'Das kannst du dann'}</h2>
          <FeatureList role={target} />
        </Card>
        {/* Full load, so that every screen starts with the new role */}
        {joined && <Button className="w-full" onClick={() => window.location.assign('/staff')}>Los geht’s</Button>}
        {!joined && target === 'team' && <Card><StaffCodeForm onDone={setJoined} /></Card>}
        {target === 'salon' && <Button className="w-full" onClick={() => navigate('/onboarding')}>Salon einrichten</Button>}
        {!joined && <p className="px-1 text-sm text-gray-600">Dein Kundenprofil mit Verlauf und Lieblingsläden behältst du.</p>}
      </div>
    </AppShell>
  )
}
