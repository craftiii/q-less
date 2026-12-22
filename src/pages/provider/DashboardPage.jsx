import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
import { Badge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { Toast } from '../../components/ui/Toast.jsx'
import { StatsBar } from '../../components/provider/StatsBar.jsx'
import { QUEUE_STATUS } from '../../config/constants.js'
import { NextUp } from '../../components/queue/NextUp.jsx'
import { entryTitle, nextInLane, serviceLabel, waitLabel } from '../../utils/queueLane.js'

function WaitingRow({ entry, showPlace = true, staff, onCall, onRemove, onReassign }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <Card className="py-2.5 relative">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-base font-bold text-gray-200 w-5 text-center shrink-0">{showPlace ? entry.place : '·'}</span>
          <div>
            <p className="text-sm font-medium leading-tight">{entryTitle(entry)}</p>
            <p className="text-xs text-gray-400">{waitLabel(entry)}</p>
          </div>
        </div>
        <button
          onClick={() => setMenuOpen(v => !v)}
          className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 shrink-0 text-lg leading-none"
          aria-label="Optionen"
        >⋯</button>
      </div>

      {menuOpen && (
        <div className="absolute right-3 top-10 z-10 bg-white border border-gray-200 rounded-xl shadow-lg py-1 min-w-40">
          {onCall && (
            <button
              className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
              onClick={() => { onCall(entry.id); setMenuOpen(false) }}
            >
              Jetzt drannehmen
            </button>
          )}
          {staff.some(m => m.id !== entry.staff_id) && (
            <>
              <p className="text-xs text-gray-400 px-3 py-1">Zuweisen an</p>
              {staff.map(m => (
                m.id !== entry.staff_id && (
                  <button key={m.id}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex items-center gap-2"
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
            className="w-full text-left px-3 py-2 text-sm text-red-500 hover:bg-red-50"
            onClick={() => { onRemove(entry.id); setMenuOpen(false) }}
          >
            {entry.scheduled_at ? 'Termin absagen' : 'No-Show entfernen'}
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
        <div className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
          style={{ background: member.color }}>
          {member.name.charAt(0).toUpperCase()}
        </div>
        <span className="font-semibold text-sm">{member.name}</span>
        <Badge color={walkInCount > 0 ? 'blue' : 'gray'} className="ml-auto">
          {walkInCount} wartend
        </Badge>
      </div>

      {inService ? (
        <Card className="border-l-4" style={{ borderLeftColor: member.color }}>
          <div className="flex justify-between items-start mb-2">
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide text-[11px]">Aktuell</p>
              <p className="font-medium text-sm">{entryTitle(inService)}</p>
              <p className="text-xs text-gray-400">{serviceLabel(inService)}</p>
            </div>
            <Badge color="green">Dran</Badge>
          </div>
          <Button className="w-full text-sm py-2" onClick={() => run(() => onNext(member.id))} disabled={advancing}>
            {advancing ? <Spinner size="sm" /> : 'Fertig — Nächster'}
          </Button>
        </Card>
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
  const navigate = useNavigate()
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

  if (loading || staffLoading) return (
    <AppShell>
      <Header title="Warteschlange" />
      <div className="flex-1 flex items-center justify-center"><Spinner size="lg" /></div>
      <BottomNav />
    </AppShell>
  )

  return (
    <AppShell>
      {toast && <Toast key={toast} message={toast} onDone={() => setToast(null)} />}
      <Header title="Warteschlange" action={
        <button
          onClick={handleToggleQueue}
          className={`text-xs font-semibold px-3 py-1.5 rounded-full transition-colors ${
            provider?.queue_open !== false
              ? 'bg-green-100 text-green-700 hover:bg-green-200'
              : 'bg-red-100 text-red-600 hover:bg-red-200'
          }`}
        >
          {provider?.queue_open !== false ? 'Queue offen' : 'Queue gesperrt'}
        </button>
      } />

      <button
        onClick={() => navigate('/provider/appointments')}
        className="flex justify-between px-4 py-3 bg-white border-b border-gray-100 text-sm font-medium text-brand-600"
      >
        <span>📅 Termine</span><span>Ansehen und eintragen →</span>
      </button>
      <StatsBar providerId={provider?.id} refreshKey={entries.length} />
      <div className="flex-1 p-4 pb-24 overflow-y-auto space-y-6">
        {staff.length > 0 ? (
          <>
            <div className={`grid gap-6 ${staff.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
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
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Nicht zugewiesen</p>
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
              <Card key={e.id} className="border-l-4 border-l-brand-500">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <p className="text-xs text-gray-400 uppercase tracking-wide text-[11px]">Aktuell</p>
                    <p className="font-semibold text-sm">{entryTitle(e)}</p>
                    <p className="text-xs text-gray-400">{serviceLabel(e)}</p>
                  </div>
                  <Badge color="green">In Bearbeitung</Badge>
                </div>
                <Button className="w-full text-sm" onClick={() => handleNext(null)}>
                  Fertig — Nächster
                </Button>
              </Card>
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
              <p className="text-center text-gray-400 py-16">Warteschlange ist leer.</p>
            )}
          </div>
        )}
      </div>
      <BottomNav />
    </AppShell>
  )
}
