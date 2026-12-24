import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore.js'
import { saveMyPhoto, setMyPool, updateMyStaffProfile } from '../../services/staffService.js'
import { getServices } from '../../services/catalogService.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Toast } from '../../components/ui/Toast.jsx'
import { PoolSetting } from '../../components/staff/PoolSetting.jsx'
import { PhotoPicker } from '../../components/staff/PhotoPicker.jsx'
import { TopSkillsPicker } from '../../components/staff/TopSkillsPicker.jsx'

export default function StaffProfilePage() {
  const navigate = useNavigate()
  const { role, staffProfile, setStaffProfile } = useAuthStore()
  const isOwner = role === 'admin'
  const [name, setName] = useState(staffProfile.name)
  const [bio, setBio] = useState(staffProfile.bio ?? '')
  const [topServiceIds, setTopServiceIds] = useState(staffProfile.top_service_ids ?? [])
  const [services, setServices] = useState([])
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  useEffect(() => {
    getServices(staffProfile.provider_id).then(setServices)
      .catch(() => setToast('Die Leistungen konnten nicht geladen werden.'))
  }, [staffProfile.provider_id])

  async function handleSave() {
    setSaving(true)
    try {
      const updated = await updateMyStaffProfile({
        name, bio, avatarPath: staffProfile.avatar_path,
        topServiceIds: topServiceIds.filter(id => services.some(s => s.id === id)),
      })
      setStaffProfile({ ...staffProfile, ...updated })
      setToast('Profil gespeichert')
    } catch {
      setToast('Fehler beim Speichern')
    }
    setSaving(false)
  }

  async function handlePool(takesPool) {
    try {
      await setMyPool(takesPool)
      setStaffProfile({ ...staffProfile, takes_pool: takesPool })
      setToast('Gespeichert')
    } catch (e) {
      setToast(e.message)
    }
  }

  async function handlePhoto(blob) {
    const updated = await saveMyPhoto(staffProfile, blob)
    setStaffProfile({ ...staffProfile, ...updated })
  }

  return (
    <AppShell>
      <Header title="Mein Profil" />

      <div className="p-4 space-y-4">
        <Card>
          <PhotoPicker member={staffProfile} onSave={handlePhoto} />
          <p className="mt-3 text-xs text-gray-500">Das Foto ist freiwillig. Du kannst es jederzeit entfernen.</p>
        </Card>

        <Card>
          <label htmlFor="profile-name" className="field-label">Name</label>
          <input id="profile-name" className="field mb-3" maxLength={60} value={name} onChange={e => setName(e.target.value)} />

          <label htmlFor="profile-bio" className="field-label">Kurz vorgestellt</label>
          <textarea
            id="profile-bio" className="field resize-none" rows={2} maxLength={160}
            placeholder="Z.B. 10 Jahre Erfahrung, spezialisiert auf…"
            value={bio}
            onChange={e => setBio(e.target.value)}
          />
        </Card>

        <Card>
          <TopSkillsPicker services={services} selected={topServiceIds} onChange={setTopServiceIds}
            hint="Was machst du am liebsten und am besten? Kunden sehen das bei der Auswahl." />
        </Card>

        <Card>
          <PoolSetting checked={staffProfile.takes_pool} onChange={handlePool} disabled={!isOwner && !staffProfile.can_self_manage}
            hint={isOwner || staffProfile.can_self_manage ? 'Ohne Haken kommen nur Kunden, die dich direkt wählen.' : 'Das stellt dein Chef ein.'} />
        </Card>

        <Button className="w-full" onClick={handleSave} disabled={saving || services.length === 0}>
          {saving ? 'Speichern…' : 'Profil speichern'}
        </Button>
        <Button variant="secondary" className="w-full" onClick={() => navigate(isOwner ? '/account' : '/staff/password')}>
          Passwort ändern
        </Button>
      </div>

      {toast && <Toast key={toast} message={toast} onDone={() => setToast(null)} />}
      <BottomNav staff />
    </AppShell>
  )
}
