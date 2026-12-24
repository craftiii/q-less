import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useProviderStore } from '../../store/providerStore.js'
import { useAuthStore } from '../../store/authStore.js'
import { useStaffMember } from '../../hooks/useStaffMember.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { Toast } from '../../components/ui/Toast.jsx'
import { AccountModal } from '../../components/staff/AccountModal.jsx'
import { ColorPicker } from '../../components/staff/ColorPicker.jsx'
import { InviteBadge } from '../../components/staff/InviteBadge.jsx'
import { PoolSetting } from '../../components/staff/PoolSetting.jsx'
import { PhotoPicker } from '../../components/staff/PhotoPicker.jsx'
import { StaffCodeBox } from '../../components/staff/StaffCodeBox.jsx'
import { TopSkillsPicker } from '../../components/staff/TopSkillsPicker.jsx'

export default function StaffMemberPage() {
  const { staffId } = useParams()
  const navigate = useNavigate()
  const { provider } = useProviderStore()
  const support = useAuthStore(s => s.support)
  const { member, services, error, reload, save, savePhoto, toggleActive, toggleSuspended, unlink, setPool, linkMe, remove } =
    useStaffMember(staffId, provider?.id)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [toast, setToast] = useState(null)

  useEffect(() => {
    if (member && !form) setForm({
      name: member.name, bio: member.bio ?? '', color: member.color, topServiceIds: member.top_service_ids,
    })
  }, [member])

  const set = changes => setForm(f => ({ ...f, ...changes }))

  async function run(action, message) {
    setBusy(true)
    try {
      await action()
      setToast(message)
    } catch {
      setToast('Das hat nicht geklappt. Bitte noch einmal versuchen.')
    }
    setBusy(false)
  }

  async function handleDelete() {
    if (!confirm(`${member.name} wirklich löschen? ${member.username ? 'Login und Foto werden' : 'Das Foto wird'} entfernt.`)) return
    setBusy(true)
    try {
      await remove()
      navigate('/provider/staff', { replace: true })
    } catch (e) {
      setToast(e.message)
      setBusy(false)
    }
  }

  async function handleUnlink() {
    if (confirm(`${member.name} vom Team trennen? Das eigene Konto bleibt, der Zugang zum Salon endet.`)) await run(unlink, 'Verbindung gelöst')
  }

  const isOwner = Boolean(member?.user_id) && member.user_id === member.provider_id
  const hasLogin = !isOwner && member?.invite_status === 'accepted'

  return (
    <AppShell>
      <Header title={member?.name ?? 'Mitarbeiter'} onBack={() => navigate('/provider/staff')} />
      {error && <p className="p-4 text-red-700" role="alert">{error}</p>}
      {!error && !form && <div className="flex justify-center py-10"><Spinner /></div>}
      {form && (
        <div className="flex-1 space-y-4 p-4">
          <Card>
            <PhotoPicker member={member} onSave={savePhoto} />
            <p className="mt-3 text-xs text-gray-500">Bitte nur mit Einverständnis von {member.name} hochladen.</p>
          </Card>

          <form className="space-y-4" onSubmit={e => { e.preventDefault(); run(() => save(form), 'Gespeichert') }}>
            <Card className="space-y-4">
              <div>
                <label htmlFor="member-name" className="field-label">Name</label>
                <input id="member-name" className="field" required maxLength={60} value={form.name} onChange={e => set({ name: e.target.value })} />
              </div>
              <div>
                <label htmlFor="member-bio" className="field-label">Kurz vorgestellt</label>
                <textarea id="member-bio" className="field resize-none" rows={2} maxLength={160} value={form.bio}
                  onChange={e => set({ bio: e.target.value })} />
              </div>
              <ColorPicker value={form.color} onChange={color => set({ color })} />
            </Card>
            <Card>
              <TopSkillsPicker services={services} selected={form.topServiceIds} onChange={topServiceIds => set({ topServiceIds })}
                hint={`Was macht ${member.name} am liebsten und am besten? Kunden sehen das bei der Auswahl.`} />
            </Card>
            <Button type="submit" className="w-full" disabled={busy}>{busy ? <Spinner size="sm" /> : 'Speichern'}</Button>
          </form>

          <Card>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Einsatz</h2>
              {member.is_active ? <Badge color="green">Im Einsatz</Badge> : <Badge color="gray">Pausiert</Badge>}
            </div>
            <p className="mt-1 text-sm text-gray-500">Wer pausiert, taucht bei Kunden nicht auf. Wartende gehen an die anderen.</p>
            <Button variant="secondary" className="mt-3 w-full" disabled={busy}
              onClick={() => run(toggleActive, member.is_active ? 'Pausiert' : 'Wieder im Einsatz')}>
              {member.is_active ? 'Pausieren' : 'Wieder einsetzen'}
            </Button>
            <div className="mt-4 space-y-3 border-t border-gray-200 pt-4">
              <PoolSetting checked={member.takes_pool} disabled={busy} onChange={v => run(() => setPool({ takes_pool: v }), 'Gespeichert')}
                hint={`Ohne Haken kommen nur Kunden, die ${member.name} direkt wählen.`} />
              {!isOwner && (
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={Boolean(member.can_self_manage)} disabled={busy} className="h-6 w-6 shrink-0 rounded accent-brand-500"
                    onChange={e => { const v = e.target.checked; run(() => setPool({ can_self_manage: v }), 'Gespeichert') }} />
                  <span>{member.name} darf das selbst umstellen</span>
                </label>
              )}
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Login</h2>
              {member.is_suspended ? <Badge color="red">Gesperrt</Badge> : <InviteBadge member={member} />}
            </div>
            {member.username && <p className="mt-1 text-sm text-gray-500 break-all">{member.username}</p>}
            {isOwner && <p className="mt-1 text-sm text-gray-500">Diese Karte gehört zum Chef-Login. In der Schlange wechselst du zwischen „Laden“ und „Meine Kunden“.</p>}
            {!isOwner && !hasLogin && (
              <div className="mt-3 space-y-2">
                <p className="text-sm text-gray-600">Hat {member.name} ein eigenes Q-Less-Konto, reicht ein Code. Ohne eigenes Konto richtest du einen Login mit Benutzername ein, dafür ist keine E-Mail nötig.</p>
                <StaffCodeBox member={member} />
              </div>
            )}
            {hasLogin && !member.username && <p className="mt-1 text-sm text-gray-500">{member.name} nutzt das eigene Q-Less-Konto.</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {isOwner && !support && <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => run(() => linkMe(false), 'Verbindung gelöst')}>Das bin ich nicht</Button>}
              {!isOwner && !hasLogin && !support && <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => run(() => linkMe(true), 'Mit deinem Login verbunden')}>Das bin ich</Button>}
              {!isOwner && !hasLogin && <Button variant="secondary" className="flex-1" onClick={() => setAccountOpen(true)}>Login mit Benutzername</Button>}
              {hasLogin && member.username && <Button variant="secondary" className="flex-1" onClick={() => setAccountOpen(true)}>Neues Passwort</Button>}
              {hasLogin && !member.username && <Button variant="secondary" className="flex-1" disabled={busy} onClick={handleUnlink}>Verbindung lösen</Button>}
              {hasLogin && member.username && (
                <Button variant="secondary" className="flex-1" disabled={busy}
                  onClick={() => run(toggleSuspended, member.is_suspended ? 'Login entsperrt' : 'Login gesperrt')}>
                  {member.is_suspended ? 'Entsperren' : 'Sperren'}
                </Button>
              )}
            </div>
          </Card>

          <Button variant="danger" className="w-full" disabled={busy} onClick={handleDelete}>Mitarbeiter löschen</Button>
        </div>
      )}

      {accountOpen && (
        <AccountModal member={member} providerName={provider.name} onClose={() => setAccountOpen(false)} onSuccess={reload} />
      )}
      {toast && <Toast key={toast} message={toast} onDone={() => setToast(null)} />}
      <BottomNav />
    </AppShell>
  )
}
