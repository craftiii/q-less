import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Plus } from 'lucide-react'
import { useProviderStore } from '../../store/providerStore.js'
import { getStaff, createStaffMember } from '../../services/staffService.js'
import { updateProvider } from '../../services/providerService.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { Avatar } from '../../components/ui/Avatar.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { ColorPicker, DEFAULT_COLOR } from '../../components/staff/ColorPicker.jsx'
import { InviteBadge } from '../../components/staff/InviteBadge.jsx'

const ASSIGNMENT_LABELS = {
  customer_choice: 'Kunde wählt',
  auto:            'Automatisch (kürzeste Wartezeit)',
  provider_assigns:'Salon weist zu',
}

// ── New staff form ──────────────────────────────────────────────────
function StaffForm({ onSave, onCancel }) {
  const [name, setName]   = useState('')
  const [color, setColor] = useState(DEFAULT_COLOR)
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
        placeholder="Name des Mitarbeiters" value={name} maxLength={60}
        onChange={e => setName(e.target.value)} required
      />
      <ColorPicker value={color} onChange={setColor} />
      <label className="flex items-center gap-3 cursor-pointer">
        <input type="checkbox" checked={canSelf} onChange={e => setCanSelf(e.target.checked)}
          className="w-5 h-5 rounded accent-brand-500" />
        <span className="text-sm text-gray-700">Darf selbst einstellen, ob Kunden aus der allgemeinen Schlange kommen</span>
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

// ── Main page ───────────────────────────────────────────────────────
export default function StaffPage() {
  const { provider, setProvider } = useProviderStore()
  const [staff, setStaff]         = useState([])
  const [loading, setLoading]     = useState(true)
  const [showAdd, setShowAdd]     = useState(false)
  const [savingMode, setSavingMode] = useState(false)

  useEffect(() => {
    if (!provider) return
    getStaff(provider.id).then(setStaff).finally(() => setLoading(false))
  }, [provider])

  async function handleAdd(data) {
    const s = await createStaffMember({ providerId: provider.id, ...data })
    setStaff(prev => [...prev, s])
    setShowAdd(false)
  }

  async function handleAssignmentChange(mode) {
    setSavingMode(true)
    const updated = await updateProvider(provider.id, { staff_assignment: mode })
    setProvider(updated)
    setSavingMode(false)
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
              <Link key={member.id} to={`/provider/staff/${member.id}`}
                className="flex min-h-[4.5rem] items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 hover:border-gray-300">
                <span className={`flex min-w-0 flex-1 items-center gap-3 ${member.is_active ? '' : 'opacity-60'}`}>
                  <Avatar name={member.name} color={member.color} path={member.avatar_path} />
                  <span className="min-w-0">
                    <span className="block text-lg font-semibold leading-snug">{member.name}</span>
                    {member.username && <span className="block truncate text-sm text-gray-500">{member.username}</span>}
                    {!member.takes_pool && <span className="block text-sm text-gray-500">Nur eigene Kunden</span>}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {!member.is_active && <Badge color="gray">Pausiert</Badge>}
                  {member.is_suspended && <Badge color="red">Gesperrt</Badge>}
                  <InviteBadge member={member} />
                </span>
                <ChevronRight size={22} className="shrink-0 text-gray-400" aria-hidden="true" />
              </Link>
            ))}
            {!loading && staff.length === 0 && (
              <p className="text-center text-gray-500 py-8">Noch keine Mitarbeiter angelegt.</p>
            )}
          </div>
        </div>
      </div>

      <BottomNav />
    </AppShell>
  )
}
