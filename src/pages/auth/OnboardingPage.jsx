import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Plus, X } from 'lucide-react'
import { supabase } from '../../services/supabase.js'
import { useAuthStore } from '../../store/authStore.js'
import { useProviderStore } from '../../store/providerStore.js'
import { createService } from '../../services/catalogService.js'
import { createStaffMember } from '../../services/staffService.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Logo } from '../../components/layout/Logo.jsx'
import { FeatureList } from '../../components/customer/FeatureList.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

const STEPS = ['Betrieb', 'Leistungen', 'Team', 'Fertig']

const COLORS = ['#1d6fd1','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899']

function StepIndicator({ current }) {
  return (
    <div className="flex items-center justify-center gap-2 mb-6">
      {STEPS.map((label, i) => (
        <div key={label} className="flex items-center gap-2">
          <div className={`flex items-center justify-center w-9 h-9 rounded-full text-sm font-bold transition-colors ${
            i < current ? 'bg-brand-500 text-white'
            : i === current ? 'bg-ticket-400 text-brand-900'
            : 'bg-gray-100 text-gray-400'
          }`}>{i < current ? <Check size={16} strokeWidth={3} /> : i + 1}</div>
          {i < STEPS.length - 1 && <div className={`w-6 h-0.5 ${i < current ? 'bg-brand-500' : 'bg-gray-200'}`} />}
        </div>
      ))}
    </div>
  )
}

// Step 1 — Betrieb
function StepBetrieb({ onNext }) {
  const { setProvider } = useProviderStore()
  const setRole = useAuthStore(s => s.setRole)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const qrToken = crypto.randomUUID()
    const { data, error } = await supabase
      .from('providers')
      .insert({ id: user.id, name, address, qr_token: qrToken })
      .select().single()
    if (error) { setError(error.message); setSaving(false); return }
    setProvider(data)
    setRole('admin') // otherwise the way to the dashboard leads back here
    onNext()
  }

  return (
    <div className="space-y-4">
      <div className="text-center">
        <h2 className="text-2xl font-extrabold">Dein Betrieb</h2>
        <p className="text-sm text-gray-500 mt-1">Wie heißt dein Betrieb?</p>
      </div>
      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="field-label">Name</label>
            <input
              className="field"
              placeholder="z.B. Friseur Müller" value={name} maxLength={80}
              onChange={e => setName(e.target.value)} required
            />
          </div>
          <div>
            <label className="field-label">Adresse <span className="text-gray-400 font-normal">(optional)</span></label>
            <input
              className="field"
              placeholder="Musterstraße 1, 12345 Stadt" value={address} maxLength={200}
              onChange={e => setAddress(e.target.value)}
            />
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? <Spinner size="sm" /> : 'Weiter'}
          </Button>
        </form>
      </Card>
    </div>
  )
}

// Step 2 — Leistungen
function StepLeistungen({ onNext, onSkip }) {
  const { provider } = useProviderStore()
  const [services, setServices] = useState([{ name: '', duration: '' }])
  const [saving, setSaving] = useState(false)

  function addRow() { setServices(prev => [...prev, { name: '', duration: '' }]) }
  function updateRow(i, field, val) {
    setServices(prev => prev.map((s, idx) => idx === i ? { ...s, [field]: val } : s))
  }
  function removeRow(i) { setServices(prev => prev.filter((_, idx) => idx !== i)) }

  async function handleSave() {
    const valid = services.filter(s => s.name.trim() && s.duration)
    if (valid.length === 0) { onSkip(); return }
    setSaving(true)
    await Promise.all(valid.map(s =>
      createService({ providerId: provider.id, name: s.name.trim(), durationMin: Number(s.duration), bufferMin: 0 })
    ))
    onNext()
  }

  return (
    <div className="space-y-4">
      <div className="text-center">
        <h2 className="text-2xl font-extrabold">Leistungen anlegen</h2>
        <p className="text-sm text-gray-500 mt-1">Was bietest du an? Kannst du später ergänzen.</p>
      </div>
      <div className="space-y-2">
        {services.map((s, i) => (
          <Card key={i} className="flex gap-2 items-center">
            <input
              className="field flex-1"
              placeholder="Name" value={s.name} maxLength={80} onChange={e => updateRow(i, 'name', e.target.value)}
            />
            <input
              type="number" min="1" max="600"
              className="field !w-24 shrink-0"
              placeholder="Min." value={s.duration} onChange={e => updateRow(i, 'duration', e.target.value)}
            />
            {services.length > 1 && (
              <button onClick={() => removeRow(i)} className="row-action shrink-0 -mx-2" aria-label="Zeile entfernen"><X size={20} /></button>
            )}
          </Card>
        ))}
        <button onClick={addRow} className="row-action -ml-1"><Plus size={18} aria-hidden="true" />Zeile hinzufügen</button>
      </div>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={handleSave} disabled={saving}>
          {saving ? <Spinner size="sm" /> : 'Weiter'}
        </Button>
        <Button variant="secondary" onClick={onSkip} disabled={saving}>Überspringen</Button>
      </div>
    </div>
  )
}

// Step 3 — Team
function StepTeam({ onNext, onSkip }) {
  const { provider } = useProviderStore()
  const [members, setMembers] = useState([{ name: '', color: COLORS[0] }])
  const [saving, setSaving] = useState(false)

  function addRow() { setMembers(prev => [...prev, { name: '', color: COLORS[prev.length % COLORS.length] }]) }
  function updateRow(i, field, val) {
    setMembers(prev => prev.map((m, idx) => idx === i ? { ...m, [field]: val } : m))
  }
  function removeRow(i) { setMembers(prev => prev.filter((_, idx) => idx !== i)) }

  async function handleSave() {
    const valid = members.filter(m => m.name.trim())
    if (valid.length === 0) { onSkip(); return }
    setSaving(true)
    await Promise.all(valid.map(m =>
      createStaffMember({ providerId: provider.id, name: m.name.trim(), color: m.color })
    ))
    onNext()
  }

  return (
    <div className="space-y-4">
      <div className="text-center">
        <h2 className="text-2xl font-extrabold">Dein Team</h2>
        <p className="text-sm text-gray-500 mt-1">Mitarbeiter anlegen — oder später in den Einstellungen.</p>
      </div>
      <div className="space-y-2">
        {members.map((m, i) => (
          <Card key={i} className="flex flex-wrap gap-2 items-center">
            <input
              className="field !w-auto flex-1"
              placeholder="Name" value={m.name} maxLength={60} onChange={e => updateRow(i, 'name', e.target.value)}
            />
            <div className="order-last flex w-full gap-1">
              {COLORS.map(c => (
                <button key={c} type="button" onClick={() => updateRow(i, 'color', c)} aria-label={`Farbe ${c}`} aria-pressed={m.color === c}
                  className={`w-9 h-9 rounded-full border-4 transition-all ${m.color === c ? 'border-gray-800' : 'border-white'}`}
                  style={{ background: c }} />
              ))}
            </div>
            {members.length > 1 && (
              <button onClick={() => removeRow(i)} className="row-action shrink-0 -mx-2" aria-label="Zeile entfernen"><X size={20} /></button>
            )}
          </Card>
        ))}
        <button onClick={addRow} className="row-action -ml-1"><Plus size={18} aria-hidden="true" />Mitarbeiter hinzufügen</button>
      </div>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={handleSave} disabled={saving}>
          {saving ? <Spinner size="sm" /> : 'Weiter'}
        </Button>
        <Button variant="secondary" onClick={onSkip} disabled={saving}>Überspringen</Button>
      </div>
    </div>
  )
}

// Step 4 — Done
function StepFertig({ onFinish }) {
  const { provider } = useProviderStore()
  const checkInUrl = provider ? `${window.location.origin}/check-in/${provider.qr_token}` : ''

  return (
    <div className="space-y-4 text-center">
      <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-ticket-400 text-brand-900"><Check size={40} strokeWidth={3} aria-hidden="true" /></span>
      <h2 className="text-2xl font-extrabold">Alles eingerichtet!</h2>
      <p className="text-sm text-gray-500">Q-Less prüft deinen Salon jetzt noch. Nach der Freigabe können sich Kunden über diesen Link einreihen.</p>
      <Card className="space-y-4">
        <h3 className="text-left text-lg font-bold">Das kannst du jetzt</h3>
        <FeatureList role="salon" />
      </Card>
      <Card>
        <p className="text-xs text-gray-400 mb-1">Dein Check-in Link</p>
        <p className="text-xs font-mono text-brand-600 break-all">{checkInUrl}</p>
        <Button variant="secondary" className="w-full mt-3 text-sm"
          onClick={() => navigator.clipboard.writeText(checkInUrl)}>
          Link kopieren
        </Button>
      </Card>
      <Button className="w-full" onClick={onFinish}>Zum Dashboard</Button>
    </div>
  )
}

export default function OnboardingPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)

  return (
    <AppShell>
      <header className="bleed bg-brand-700 px-5 py-6" style={{ '--bleed': '#083c3f' }}><Logo /></header>
      <div className="flex-1 px-5 py-6">
        <div className="w-full space-y-2">
          <StepIndicator current={step} />
          {step === 0 && <StepBetrieb onNext={() => setStep(1)} />}
          {step === 1 && <StepLeistungen onNext={() => setStep(2)} onSkip={() => setStep(2)} />}
          {step === 2 && <StepTeam onNext={() => setStep(3)} onSkip={() => setStep(3)} />}
          {step === 3 && <StepFertig onFinish={() => navigate('/provider', { replace: true })} />}
        </div>
      </div>
    </AppShell>
  )
}
