import { useEffect, useState } from 'react'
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
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { Toast } from '../../components/ui/Toast.jsx'

const COLORS = ['#0ea5e9','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899','#14b8a6','#f97316']

const ASSIGNMENT_LABELS = {
  customer_choice: 'Kunde wählt',
  auto:            'Automatisch (kürzeste Queue)',
  provider_assigns:'Provider weist zu',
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
        className="w-full rounded-xl border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        placeholder="Name des Mitarbeiters" value={name}
        onChange={e => setName(e.target.value)} required
      />
      <div>
        <p className="text-xs text-gray-500 mb-2">Farbe (für Dashboard)</p>
        <div className="flex gap-2 flex-wrap">
          {COLORS.map(c => (
            <button key={c} type="button" onClick={() => setColor(c)}
              className={`w-7 h-7 rounded-full border-2 transition-all ${color === c ? 'border-gray-800 scale-110' : 'border-transparent'}`}
              style={{ background: c }} />
          ))}
        </div>
      </div>
      <label className="flex items-center gap-3 cursor-pointer">
        <input type="checkbox" checked={canSelf} onChange={e => setCanSelf(e.target.checked)}
          className="w-4 h-4 rounded accent-brand-500" />
        <span className="text-sm text-gray-700">Darf eigene Queue selbst managen</span>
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

  const input = 'w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold">{isReset ? 'Neues Passwort' : 'Login'} für {member.name}</p>
          <button onClick={onClose} className="text-gray-400 text-lg" aria-label="Schließen">✕</button>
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
              className="w-full text-left border border-gray-200 rounded-xl p-4 hover:border-blue-400 transition-colors"
            >
              <p className="font-medium text-sm">Benutzername + Passwort</p>
              <p className="text-xs text-gray-500 mt-0.5">Keine E-Mail nötig. Du gibst die Zugangsdaten weiter.</p>
            </button>
            <button
              onClick={() => setMode('invite')}
              className="w-full text-left border border-gray-200 rounded-xl p-4 hover:border-blue-400 transition-colors"
            >
              <p className="font-medium text-sm">Per E-Mail einladen</p>
              <p className="text-xs text-gray-500 mt-0.5">Mitarbeiter bekommt einen Link per E-Mail.</p>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {!isReset && (
              <button type="button" onClick={() => { setMode(null); setError(null) }}
                className="text-xs text-gray-400 hover:text-gray-600">← Zurück</button>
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
                    <label htmlFor="staff-username" className="block text-xs text-gray-500 mb-1">Benutzername</label>
                    <input
                      id="staff-username" type="text" required minLength={3} maxLength={40} className={input}
                      autoCapitalize="none" autoCorrect="off" spellCheck={false}
                      value={username} onChange={e => setUsername(e.target.value.trim().toLowerCase())}
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="staff-password" className="block text-xs text-gray-500 mb-1">Startpasswort</label>
                  <input
                    id="staff-password" type="text" required minLength={MIN_PASSWORD_LENGTH} className={input}
                    autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
                    value={password} onChange={e => setPassword(e.target.value)}
                  />
                </div>
              </>
            )}

            {error && <p className="text-sm text-red-600">{error}</p>}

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
        title="Mitarbeiter"
        action={
          <Button variant="ghost" className="text-brand-500 font-semibold"
            onClick={() => setShowAdd(v => !v)}>
            {showAdd ? 'Abbrechen' : '+ Neu'}
          </Button>
        }
      />
      <div className="flex-1 p-4 space-y-5 pb-24">

        {/* Assignment mode */}
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Zuweisung beim Check-in</p>
          <Card className="space-y-2">
            {Object.entries(ASSIGNMENT_LABELS).map(([mode, label]) => (
              <label key={mode} className="flex items-center gap-3 cursor-pointer py-1">
                <input type="radio" name="assignment"
                  checked={provider?.staff_assignment === mode}
                  onChange={() => handleAssignmentChange(mode)}
                  className="accent-brand-500" disabled={savingMode} />
                <span className="text-sm text-gray-700">{label}</span>
              </label>
            ))}
          </Card>
        </div>

        {/* Add form */}
        {showAdd && (
          <Card className="border-brand-200 bg-brand-50">
            <p className="text-sm font-medium text-brand-700 mb-2">Neuer Mitarbeiter</p>
            <StaffForm onSave={handleAdd} onCancel={() => setShowAdd(false)} />
          </Card>
        )}

        {/* Staff list */}
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Team</p>
          {loading && <div className="flex justify-center py-8"><Spinner /></div>}
          <div className="space-y-2">
            {staff.map(member => (
              <Card key={member.id} className={member.is_active ? '' : 'opacity-50'}>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0"
                    style={{ background: member.color }}>
                    {member.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm">{member.name}</p>
                    {member.username && <p className="text-xs text-gray-500 truncate">{member.username}</p>}
                    <div className="flex gap-1 mt-0.5 flex-wrap items-center">
                      {!member.is_active && <Badge color="gray">Inaktiv</Badge>}
                      {member.is_suspended && <Badge color="red">Gesperrt</Badge>}
                      {inviteStatus(member)}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 items-end shrink-0 text-xs text-gray-400">
                    {/* Account button */}
                    {member.invite_status !== 'accepted' ? (
                      <button
                        onClick={() => setAccountModal(member)}
                        className="text-blue-500 font-medium hover:text-blue-700"
                      >
                        Login einrichten
                      </button>
                    ) : (
                      <button
                        onClick={() => handleSuspend(member)}
                        className={member.is_suspended ? 'text-green-600 hover:text-green-800' : 'hover:text-gray-600'}
                      >
                        {member.is_suspended ? 'Entsperren' : 'Sperren'}
                      </button>
                    )}
                    {member.username && (
                      <button onClick={() => setAccountModal(member)} className="hover:text-gray-600">
                        Neues Passwort
                      </button>
                    )}
                    <button
                      onClick={() => handleToggleActive(member)}
                      className="hover:text-gray-600"
                    >{member.is_active ? 'Pausieren' : 'Aktivieren'}</button>
                    <button
                      onClick={() => handleDelete(member)}
                      className="text-red-400 hover:text-red-600"
                    >Löschen</button>
                  </div>
                </div>
              </Card>
            ))}
            {!loading && staff.length === 0 && (
              <p className="text-center text-gray-400 py-8 text-sm">Noch keine Mitarbeiter angelegt.</p>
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
