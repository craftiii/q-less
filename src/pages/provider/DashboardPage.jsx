import { useEffect, useState } from 'react'
import { Ellipsis } from 'lucide-react'
import { useProviderStore } from '../../store/providerStore.js'
import { useQueueStore } from '../../store/queueStore.js'
import { useQueue } from '../../hooks/useQueue.js'
import { advanceQueue, callEntry, removeFromQueue, reassignStaff } from '../../services/queueService.js'
import { getActiveStaff } from '../../services/staffService.js'
import { updateProvider } from '../../services/providerService.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Avatar } from '../../components/ui/Avatar.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { Toast } from '../../components/ui/Toast.jsx'
import { ViewSwitch } from '../../components/layout/ViewSwitch.jsx'
import { LicenseNotice } from '../../components/provider/LicenseNotice.jsx'
import { StatsBar } from '../../components/provider/StatsBar.jsx'
import { QUEUE_STATUS } from '../../config/constants.js'
import { CurrentTicket } from '../../components/queue/CurrentTicket.jsx'
import { NextUp } from '../../components/queue/NextUp.jsx'
import { entryTitle, nextInLane, waitLabel } from '../../utils/queueLane.js'

function WaitingRow({ entry, showPlace = true, staff, onCall, onRemove, onReassign }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <Card className="py-2.5 relative">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-2xl font-extrabold text-brand-500 w-8 text-center shrink-0 tabular-nums">{showPlace ? entry.place : '·'}</span>
          <div className="min-w-0">
            <p className="font-semibold leading-tight">{entryTitle(entry)}</p>
            <p className="text-sm text-gray-500">{waitLabel(entry)}</p>
          </div>
        </div>
        <button
          onClick={() => setMenuOpen(v => !v)}
          className="row-action shrink-0 -mr-2"
          aria-label="Optionen" aria-expanded={menuOpen}
        ><Ellipsis size={22} /></button>
      </div>

      {menuOpen && (
        <div className="absolute right-3 top-14 z-10 bg-white border border-gray-200 rounded-xl shadow-lg py-1 min-w-52">
          {onCall && (
            <button
              className="w-full min-h-11 text-left px-4 py-2 text-sm font-medium hover:bg-gray-50"
              onClick={() => { onCall(entry.id); setMenuOpen(false) }}
            >
              Jetzt drannehmen
            </button>
          )}
          {staff.some(m => m.id !== entry.staff_id) && (
            <>
              <p className="text-xs text-gray-500 px-4 pt-2">Zuweisen an</p>
              {staff.map(m => (
                m.id !== entry.staff_id && (
                  <button key={m.id}
                    className="w-full min-h-11 text-left px-4 py-2 text-sm font-medium hover:bg-gray-50 flex items-center gap-2"
                    onClick={() => { onReassign(entry.id, m.id); setMenuOpen(false) }}
                  >
                    <span className="w-4 h-4 rounded-full shrink-0" style={{ background: m.color }} />
                    {m.name}
                  </button>
                )
              ))}
              <div className="border-t border-gray-100 my-1" />
            </>
          )}
          <button
            className="w-full min-h-11 text-left px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
            onClick={() => { onRemove(entry.id); setMenuOpen(false) }}
          >
            {entry.scheduled_at ? 'Termin absagen' : 'Nicht erschienen'}
          </button>
        </div>
      )}
    </Card>
  )
}

function StaffLane({ member, entries, next, allStaff, onNext, onCall, onRemove, onReassign }) {
  const inService = entries.find(e => e.status === QUEUE_STATUS.IN_SERVICE)
  const waiting = entries.filter(e => e.status === QUEUE_STATUS.WAITING)
  const walkInCount = waiting.filter(e => !e.scheduled_at).length
  const [advancing, setAdvancing] = useState(false)

  async function run(action) {
    setAdvancing(true)
    await action()
    setAdvancing(false)
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 px-1">
        <Avatar name={member.name} color={member.color} path={member.avatar_path} size="sm" />
        <h2 className="text-lg font-bold truncate">{member.name}</h2>
        <Badge color={walkInCount > 0 ? 'blue' : 'gray'} className="ml-auto">
          {walkInCount} wartend
        </Badge>
      </div>

      {inService ? (
        <CurrentTicket entry={inService}>
          <Button className="w-full" onClick={() => run(() => onNext(member.id))} disabled={advancing}>
            {advancing ? <Spinner size="sm" /> : 'Fertig, Nächster'}
          </Button>
        </CurrentTicket>
      ) : (
        <NextUp
          next={next}
          busy={advancing}
          onNext={() => run(() => onNext(member.id))}
          onCall={id => run(() => onCall(id, member.id))}
        />
      )}

      {waiting.map(e => (
        <WaitingRow
          key={e.id}
          entry={e}
          staff={allStaff}
          onCall={inService ? null : id => onCall(id, member.id)}
          onRemove={onRemove}
          onReassign={onReassign}
        />
      ))}
    </div>
  )
}

export default function DashboardPage() {
  const { provider, setProvider } = useProviderStore()
  const { entries, loading } = useQueueStore()
  const [staff, setStaff] = useState([])
  const [staffLoading, setStaffLoading] = useState(true)
  const [toast, setToast] = useState(null)

  const reload = useQueue(provider?.id, () => setToast('Neuer Kunde in der Warteschlange'))

  useEffect(() => {
    if (!provider) return
    getActiveStaff(provider.id).then(setStaff).finally(() => setStaffLoading(false))
  }, [provider])

  async function run(action) {
    try {
      await action()
    } catch (e) {
      setToast(e.message)
    }
    await reload()
  }

  const handleNext = staffId => run(async () => {
    const called = await advanceQueue(provider.id, staffId)
    if (!called) setToast('Fertig. Gerade ist niemand dran.')
  })
  const handleCall     = (entryId, staffId) => run(() => callEntry(entryId, staffId))
  const handleRemove   = entryId => run(() => removeFromQueue(entryId))
  const handleReassign = (entryId, newStaffId) => run(() => reassignStaff(entryId, newStaffId))

  async function handleToggleQueue() {
    const updated = await updateProvider(provider.id, { queue_open: !provider.queue_open })
    setProvider(updated)
  }

  const activeEntries = entries.filter(e =>
    e.status === QUEUE_STATUS.WAITING || e.status === QUEUE_STATUS.IN_SERVICE
  )
  const totalInService = entries.filter(e => e.status === QUEUE_STATUS.IN_SERVICE).length
  const unassigned     = staff.length > 0
    ? activeEntries.filter(e => !staff.some(m => m.id === e.staff_id))
    : []

  const isOpen = provider?.queue_open !== false

  if (loading || staffLoading) return (
    <AppShell>
      <Header title="Warteschlange" />
      <div className="flex-1 flex items-center justify-center"><Spinner size="lg" /></div>
      <BottomNav />
    </AppShell>
  )

  return (
    <AppShell wide>
      {toast && <Toast key={toast} message={toast} onDone={() => setToast(null)} />}
      <Header title="Warteschlange" action={
        <button
          onClick={handleToggleQueue}
          aria-pressed={isOpen}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/15 px-4 text-sm font-semibold hover:bg-white/25"
        >
          <span className={`h-2.5 w-2.5 rounded-full ${isOpen ? 'bg-green-400' : 'bg-red-400'}`} />
          {isOpen ? 'Geöffnet' : 'Geschlossen'}
        </button>
      } />

      <StatsBar providerId={provider?.id} refreshKey={entries.map(e => e.id).join()} />
      <ViewSwitch />
      <LicenseNotice provider={provider} />
      <div className="flex-1 px-4 py-5 space-y-6">
        {staff.length > 0 ? (
          <>
            <div className={`grid gap-6 ${staff.length > 1 ? 'md:grid-cols-2' : ''} ${staff.length > 2 ? 'lg:grid-cols-3' : ''}`}>
              {staff.map(member => (
                <StaffLane
                  key={member.id}
                  member={member}
                  entries={activeEntries.filter(e => e.staff_id === member.id)}
                  next={nextInLane(activeEntries, member.id)}
                  allStaff={staff}
                  onNext={handleNext}
                  onCall={handleCall}
                  onRemove={handleRemove}
                  onReassign={handleReassign}
                />
              ))}
            </div>

            {unassigned.length > 0 && (
              <div className="space-y-2">
                <p className="section-label">Nicht zugewiesen</p>
                {unassigned.map(e => (
                  <WaitingRow
                    key={e.id}
                    entry={e}
                    showPlace={false}
                    staff={staff}
                    onRemove={handleRemove}
                    onReassign={handleReassign}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          /* Single queue — no staff */
          <div className="space-y-2">
            {activeEntries.filter(e => e.status === QUEUE_STATUS.IN_SERVICE).map(e => (
              <CurrentTicket key={e.id} entry={e}>
                <Button className="w-full" onClick={() => handleNext(null)}>Fertig, Nächster</Button>
              </CurrentTicket>
            ))}

            {totalInService === 0 && activeEntries.length > 0 && (
              <NextUp
                next={nextInLane(activeEntries, null)}
                onNext={() => handleNext(null)}
                onCall={id => handleCall(id, null)}
              />
            )}

            {activeEntries.filter(e => e.status === QUEUE_STATUS.WAITING).map(e => (
              <WaitingRow
                key={e.id}
                entry={e}
                staff={[]}
                onCall={totalInService > 0 ? null : id => handleCall(id, null)}
                onRemove={handleRemove}
                onReassign={handleReassign}
              />
            ))}

            {activeEntries.length === 0 && (
              <p className="text-center text-lg text-gray-500 py-16">Gerade wartet niemand.</p>
            )}
          </div>
        )}
      </div>
      <BottomNav />
    </AppShell>
  )
}
