import { useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useProviderStore } from '../../store/providerStore.js'
import {
  getStaff, createStaffMember, updateStaffMember,
  createStaffLogin, resetStaffPassword, inviteStaffMember,
  suspendStaffMember, deleteStaffMember,
} from '../../services/staffService.js'
import { updateProvider } from '../../services/providerService.js'
import { generateStartPassword, suggestUsername } from '../../utils/staffLogin.js'
import { MIN_PASSWORD_LENGTH } from '../../config/constants.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { Avatar } from '../../components/ui/Avatar.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { Toast } from '../../components/ui/Toast.jsx'

const COLORS = ['#1d6fd1','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899','#14b8a6','#f97316']

const ASSIGNMENT_LABELS = {
  customer_choice: 'Kunde wählt',
  auto:            'Automatisch (kürzeste Wartezeit)',
  provider_assigns:'Salon weist zu',
}

// ── New staff form ──────────────────────────────────────────────────
function StaffForm({ onSave, onCancel }) {
  const [name, setName]   = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [canSelf, setCanSelf] = useState(false)
  const [saving, setSaving]   = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    await onSave({ name, color, canSelfManage: canSelf })
    setSaving(false)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-1">
      <input
        className="field"
        placeholder="Name des Mitarbeiters" value={name}
        onChange={e => setName(e.target.value)} required
      />
      <div>
        <p className="field-label">Farbe</p>
        <div className="flex gap-2 flex-wrap">
          {COLORS.map(c => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Farbe ${c}`} aria-pressed={color === c}
              className={`w-11 h-11 rounded-full border-4 transition-all ${color === c ? 'border-gray-800' : 'border-white'}`}
              style={{ background: c }} />
          ))}
        </div>
      </div>
      <label className="flex items-center gap-3 cursor-pointer">
        <input type="checkbox" checked={canSelf} onChange={e => setCanSelf(e.target.checked)}
          className="w-5 h-5 rounded accent-brand-500" />
        <span className="text-sm text-gray-700">Darf die eigene Schlange selbst steuern</span>
      </label>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={saving}>
          {saving ? <Spinner size="sm" /> : 'Hinzufügen'}
        </Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>Abbrechen</Button>
      </div>
    </form>
  )
}

// ── Account setup modal ─────────────────────────────────────────────
function AccountModal({ member, providerName, onClose, onSuccess }) {
  const isReset = Boolean(member.username)
  const [mode, setMode]       = useState(isReset ? 'reset' : null) // null | 'create' | 'invite' | 'reset'
  const [email, setEmail]     = useState(member.email ?? '')
  const [username, setUsername] = useState(member.username ?? suggestUsername(member.name, providerName))
  const [password, setPassword] = useState(generateStartPassword)
  const [saving, setSaving]   = useState(false)
  const [error, setError]     = useState(null)
  const [done, setDone]       = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      if (mode === 'invite') await inviteStaffMember(member.id, email)
      else if (mode === 'reset') await resetStaffPassword(member.id, password)
      else await createStaffLogin(member.id, username, password)
      setDone(true)
      onSuccess()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const input = 'field'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-900/60 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-lg font-bold">{isReset ? 'Neues Passwort' : 'Login'} für {member.name}</p>
          <button onClick={onClose} className="row-action -mr-2" aria-label="Schließen"><X size={22} /></button>
        </div>

        {done ? (
          <div className="space-y-4">
            {mode === 'invite' ? (
              <p className="text-sm text-gray-600">Einladung an <strong>{email}</strong> verschickt.</p>
            ) : (
              <>
                <p className="text-sm text-gray-600">
                  Gib {member.name} diese Zugangsdaten. Das Passwort siehst du nur jetzt.
                </p>
                <dl className="rounded-xl bg-gray-50 p-4 space-y-3">
                  <div>
                    <dt className="text-xs text-gray-500">Benutzername</dt>
                    <dd className="font-mono text-lg break-all">{username}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Startpasswort</dt>
                    <dd className="font-mono text-lg break-all">{password}</dd>
                  </div>
                </dl>
                <p className="text-xs text-gray-500">Beim nächsten Login vergibt {member.name} ein eigenes Passwort.</p>
              </>
            )}
            <Button className="w-full" onClick={onClose}>Fertig</Button>
          </div>
        ) : !mode ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-500">Wie soll {member.name} sich einloggen?</p>
            <button
              onClick={() => setMode('create')}
              className="w-full text-left border border-gray-200 rounded-xl p-4 hover:border-brand-500 transition-colors"
            >
              <p className="font-medium text-sm">Benutzername + Passwort</p>
              <p className="text-xs text-gray-500 mt-0.5">Keine E-Mail nötig. Du gibst die Zugangsdaten weiter.</p>
            </button>
            <button
              onClick={() => setMode('invite')}
              className="w-full text-left border border-gray-200 rounded-xl p-4 hover:border-brand-500 transition-colors"
            >
              <p className="font-medium text-sm">Per E-Mail einladen</p>
              <p className="text-xs text-gray-500 mt-0.5">Mitarbeiter bekommt einen Link per E-Mail.</p>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {!isReset && (
              <button type="button" onClick={() => { setMode(null); setError(null) }}
                className="row-action -ml-2.5">Zurück</button>
            )}

            {mode === 'invite' ? (
              <input
                type="email" required placeholder="E-Mail-Adresse" className={input}
                value={email} onChange={e => setEmail(e.target.value)}
              />
            ) : (
              <>
                {mode === 'create' && (
                  <div>
                    <label htmlFor="staff-username" className="field-label">Benutzername</label>
                    <input
                      id="staff-username" type="text" required minLength={3} maxLength={40} className={input}
                      autoCapitalize="none" autoCorrect="off" spellCheck={false}
                      value={username} onChange={e => setUsername(e.target.value.trim().toLowerCase())}
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="staff-password" className="field-label">Startpasswort</label>
                  <input
                    id="staff-password" type="text" required minLength={MIN_PASSWORD_LENGTH} className={input}
                    autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
                    value={password} onChange={e => setPassword(e.target.value)}
                  />
                </div>
              </>
            )}

            {error && <p className="text-sm text-red-700">{error}</p>}

            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? <Spinner size="sm" />
                : mode === 'invite' ? 'Einladung senden'
                : mode === 'reset' ? 'Passwort zurücksetzen' : 'Login anlegen'}
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}

// ── Main page ───────────────────────────────────────────────────────
export default function StaffPage() {
  const { provider, setProvider } = useProviderStore()
  const [staff, setStaff]         = useState([])
  const [loading, setLoading]     = useState(true)
  const [showAdd, setShowAdd]     = useState(false)
  const [savingMode, setSavingMode] = useState(false)
  const [accountModal, setAccountModal] = useState(null) // staff member
  const [toast, setToast]         = useState(null)

  useEffect(() => {
    if (!provider) return
    getStaff(provider.id).then(setStaff).finally(() => setLoading(false))
  }, [provider])

  async function handleAdd(data) {
    const s = await createStaffMember({ providerId: provider.id, ...data })
    setStaff(prev => [...prev, s])
    setShowAdd(false)
  }

  async function handleToggleActive(member) {
    const s = await updateStaffMember(member.id, { is_active: !member.is_active })
    setStaff(prev => prev.map(x => x.id === s.id ? s : x))
  }

  async function handleSuspend(member) {
    await suspendStaffMember(member.id, !member.is_suspended)
    setStaff(prev => prev.map(x => x.id === member.id
      ? { ...x, is_suspended: !member.is_suspended } : x))
    setToast({ message: member.is_suspended ? 'Zugang entsperrt' : 'Zugang gesperrt', type: 'success' })
  }

  async function handleDelete(member) {
    if (!confirm(`${member.name} wirklich löschen? Der Login wird entfernt.`)) return
    try {
      await deleteStaffMember(member.id)
    } catch (err) {
      setToast({ message: err.message, type: 'error' })
      return
    }
    setStaff(prev => prev.filter(x => x.id !== member.id))
    setToast({ message: `${member.name} gelöscht`, type: 'success' })
  }

  async function handleAssignmentChange(mode) {
    setSavingMode(true)
    const updated = await updateProvider(provider.id, { staff_assignment: mode })
    setProvider(updated)
    setSavingMode(false)
  }

  function inviteStatus(member) {
    if (member.invite_status === 'accepted') return member.must_change_password
      ? <Badge color="yellow">Startpasswort</Badge>
      : <Badge color="green">Login aktiv</Badge>
    if (!member.email) return null
    return <Badge color="yellow">Einladung ausstehend</Badge>
  }

  return (
    <AppShell>
      <Header
        title="Team"
        action={
          <Button variant="onDark" className="!min-h-11 px-4 text-sm"
            onClick={() => setShowAdd(v => !v)}>
            {showAdd ? 'Abbrechen' : <><Plus size={18} aria-hidden="true" />Neu</>}
          </Button>
        }
      />
      <div className="flex-1 p-4 space-y-5">

        {/* Assignment mode */}
        <div>
          <p className="section-label mb-2">Zuweisung beim Check-in</p>
          <Card className="py-2">
            {Object.entries(ASSIGNMENT_LABELS).map(([mode, label]) => (
              <label key={mode} className="flex items-center gap-3 cursor-pointer min-h-11">
                <input type="radio" name="assignment"
                  checked={provider?.staff_assignment === mode}
                  onChange={() => handleAssignmentChange(mode)}
                  className="w-5 h-5 accent-brand-500" disabled={savingMode} />
                <span>{label}</span>
              </label>
            ))}
          </Card>
        </div>

        {/* Add form */}
        {showAdd && (
          <Card className="border-brand-200 bg-brand-50">
            <p className="text-lg font-bold mb-2">Neuer Mitarbeiter</p>
            <StaffForm onSave={handleAdd} onCancel={() => setShowAdd(false)} />
          </Card>
        )}

        {/* Staff list */}
        <div>
          <p className="section-label mb-2">Mitarbeiter</p>
          {loading && <div className="flex justify-center py-8"><Spinner /></div>}
          <div className="space-y-2">
            {staff.map(member => (
              <Card key={member.id} className="pb-1.5">
                <div className={`flex items-center gap-3 ${member.is_active ? '' : 'opacity-60'}`}>
                  <Avatar name={member.name} color={member.color} />
                  <div className="flex-1 min-w-0">
                    <p className="text-lg font-semibold leading-snug">{member.name}</p>
                    {member.username && <p className="text-sm text-gray-500 truncate">{member.username}</p>}
                  </div>
                  <div className="flex flex-col gap-1 items-end shrink-0">
                    {!member.is_active && <Badge color="gray">Pausiert</Badge>}
                    {member.is_suspended && <Badge color="red">Gesperrt</Badge>}
                    {inviteStatus(member)}
                  </div>
                </div>
                <div className="mt-3 -mx-2.5 flex flex-wrap border-t border-gray-100 pt-1">
                  {member.invite_status !== 'accepted' && (
                    <button onClick={() => setAccountModal(member)} className="row-action">Login einrichten</button>
                  )}
                  <button onClick={() => handleToggleActive(member)} className="row-action">
                    {member.is_active ? 'Pausieren' : 'Aktivieren'}
                  </button>
                  {member.invite_status === 'accepted' && (
                    <button onClick={() => handleSuspend(member)} className="row-action">
                      {member.is_suspended ? 'Entsperren' : 'Sperren'}
                    </button>
                  )}
                  {member.username && (
                    <button onClick={() => setAccountModal(member)} className="row-action">Neues Passwort</button>
                  )}
                  <button onClick={() => handleDelete(member)} className="row-action text-red-700">Löschen</button>
                </div>
              </Card>
            ))}
            {!loading && staff.length === 0 && (
              <p className="text-center text-gray-500 py-8">Noch keine Mitarbeiter angelegt.</p>
            )}
          </div>
        </div>
      </div>

      {accountModal && (
        <AccountModal
          member={accountModal}
          providerName={provider.name}
          onClose={() => setAccountModal(null)}
          onSuccess={() => getStaff(provider.id).then(setStaff)}
        />
      )}

      {toast && <Toast message={toast.message} onDone={() => setToast(null)} />}
      <BottomNav />
    </AppShell>
  )
}
