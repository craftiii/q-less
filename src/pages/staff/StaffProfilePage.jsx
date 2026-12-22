import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore.js'
import { updateMyStaffProfile } from '../../services/staffService.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { Avatar } from '../../components/ui/Avatar.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Toast } from '../../components/ui/Toast.jsx'

const SPECIALTY_OPTIONS = [
  'Herrenhaarschnitt', 'Damenhaarschnitt', 'Kinderhaarschnitt',
  'Bart', 'Rasur', 'Färben', 'Strähnen', 'Dauerwelle', 'Styling'
]

export default function StaffProfilePage() {
  const navigate = useNavigate()
  const { staffProfile, setStaffProfile } = useAuthStore()
  const [name, setName] = useState(staffProfile?.name || '')
  const [bio, setBio] = useState(staffProfile?.bio || '')
  const [specialties, setSpecialties] = useState(staffProfile?.specialties || [])
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  function toggleSpecialty(s) {
    setSpecialties(prev =>
      prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]
    )
  }

  async function handleSave() {
    setSaving(true)
    try {
      const updated = await updateMyStaffProfile({ name, bio, specialties })
      setStaffProfile({ ...staffProfile, ...updated })
      setToast({ message: 'Profil gespeichert', type: 'success' })
    } catch {
      setToast({ message: 'Fehler beim Speichern', type: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppShell>
      <Header title="Mein Profil" />

      <div className="p-4 space-y-4">
        <Card>
          <div className="flex items-center gap-4 mb-4">
            <Avatar name={name} color={staffProfile?.color} size="lg" />
            <div>
              <p className="text-xl font-bold">{name}</p>
              <p className="text-sm text-gray-500 break-all">{staffProfile?.username || staffProfile?.email || ''}</p>
            </div>
          </div>

          <label className="field-label">Name</label>
          <input
            className="field mb-3"
            value={name}
            onChange={e => setName(e.target.value)}
          />

          <label className="field-label">Kurz-Bio</label>
          <textarea
            className="field resize-none"
            rows={3}
            placeholder="Z.B. 10 Jahre Erfahrung, spezialisiert auf…"
            value={bio}
            onChange={e => setBio(e.target.value)}
          />
        </Card>

        <Card>
          <p className="text-lg font-bold mb-3">Spezialisierungen</p>
          <div className="flex flex-wrap gap-2">
            {SPECIALTY_OPTIONS.map(s => (
              <button
                key={s}
                onClick={() => toggleSpecialty(s)}
                className={`chip ${
specialties.includes(s) ? 'chip-on' : 'chip-off'}`}
              >
                {s}
              </button>
            ))}
          </div>
        </Card>

        <Button className="w-full" onClick={handleSave} disabled={saving}>
          {saving ? 'Speichern…' : 'Profil speichern'}
        </Button>
        <Button variant="secondary" className="w-full" onClick={() => navigate('/staff/password')}>
          Passwort ändern
        </Button>
      </div>

      {toast && <Toast message={toast.message} onDone={() => setToast(null)} />}
      <BottomNav staff />
    </AppShell>
  )
}
