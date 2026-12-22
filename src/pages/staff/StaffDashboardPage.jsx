import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../services/supabase.js'
import { useAuthStore } from '../../store/authStore.js'
import { advanceQueue, callEntry, getQueueBoard, removeFromQueue } from '../../services/queueService.js'
import { getStaffStats } from '../../services/statsService.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { Toast } from '../../components/ui/Toast.jsx'
import { NextUp } from '../../components/queue/NextUp.jsx'
import { entryTitle, nextInLane, serviceLabel, waitLabel } from '../../utils/queueLane.js'
import { QUEUE_REFRESH_INTERVAL, QUEUE_STATUS } from '../../config/constants.js'

const FILTER_ALL  = 'all'
const FILTER_MINE = 'mine'

export default function StaffDashboardPage() {
  const { staffProfile } = useAuthStore()
  const navigate = useNavigate()

  const [entries, setEntries]   = useState([])
  const [stats, setStats]       = useState(null)
  const [loading, setLoading]   = useState(true)
  const [filter, setFilter]     = useState(FILTER_MINE)
  const [toast, setToast]       = useState(null)

  const providerId = staffProfile?.provider_id
  const staffId    = staffProfile?.id

  async function loadQueue() {
    if (!providerId) return
    try {
      setEntries(await getQueueBoard(providerId))
    } catch {
      setToast({ message: 'Warteschlange konnte nicht geladen werden', type: 'error' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadQueue()
    getStaffStats(staffId).then(setStats).catch(() => {})

    const channel = supabase
      .channel(`staff-full-queue:${providerId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'queue_entries',
        filter: `provider_id=eq.${providerId}`,
      }, loadQueue)
      .subscribe()
    // Wait times count down even when nobody touches the queue
    const timer = setInterval(loadQueue, QUEUE_REFRESH_INTERVAL)

    return () => { clearInterval(timer); supabase.removeChannel(channel) }
  }, [providerId, staffId])

  // Unique service names in queue for service-filter chips
  const serviceFilters = useMemo(() => {
    const names = [...new Set(entries.map(e => e.services?.name).filter(Boolean))]
    return names
  }, [entries])

  const filtered = useMemo(() => {
    if (filter === FILTER_MINE) return entries.filter(e => e.staff_id === staffId)
    if (filter === FILTER_ALL)  return entries
    return entries.filter(e => e.services?.name === filter)
  }, [entries, filter, staffId])

  // The card on top is always the own lane, whatever the filter shows below
  const current = entries.find(e => e.staff_id === staffId && e.status === QUEUE_STATUS.IN_SERVICE)
  const next    = nextInLane(entries, staffId)
  const others  = filtered.filter(e => e !== current)
  const waitingCount = others.filter(e => e.status === QUEUE_STATUS.WAITING && !e.scheduled_at).length

  async function handleNext() {
    try {
      const called = await advanceQueue(providerId, staffId)
      await loadQueue()
      setToast({ message: called ? 'Nächster Kunde wird gerufen' : 'Fertig. Gerade ist niemand dran.' })
    } catch {
      setToast({ message: 'Fehler beim Weiterschalten', type: 'error' })
    }
  }

  async function handleCall(entryId) {
    try {
      await callEntry(entryId, staffId)
    } catch (e) {
      setToast({ message: e.message, type: 'error' })
    }
    await loadQueue()
  }

  async function handleNoShow(entryId) {
    try {
      await removeFromQueue(entryId)
      await loadQueue()
      setToast({ message: 'Kunde entfernt', type: 'success' })
    } catch {
      setToast({ message: 'Fehler', type: 'error' })
    }
  }

  if (loading) return <div className="flex h-screen items-center justify-center"><Spinner size="lg" /></div>

  return (
    <AppShell>
      <Header
        title={staffProfile?.name || 'Meine Queue'}
        action={
          <div className="flex gap-3">
            <button onClick={() => navigate('/staff/appointments')} className="text-sm text-blue-400">Termine</button>
            <button onClick={() => navigate('/staff/profile')} className="text-sm text-blue-400">Profil</button>
            <button onClick={() => supabase.auth.signOut()} className="text-sm text-gray-400">Abmelden</button>
          </div>
        }
      />

      <div className="p-4 space-y-4">

        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-3 gap-2">
            <Card className="text-center py-2.5">
              <p className="text-xl font-bold">{stats.todayDone}</p>
              <p className="text-xs text-gray-400 mt-0.5">Heute</p>
            </Card>
            <Card className="text-center py-2.5">
              <p className="text-xl font-bold">{stats.weekDone}</p>
              <p className="text-xs text-gray-400 mt-0.5">Diese Woche</p>
            </Card>
            <Card className="text-center py-2.5">
              <p className="text-xl font-bold">{stats.avgWaitMin ?? '—'}</p>
              <p className="text-xs text-gray-400 mt-0.5">Ø Min.</p>
            </Card>
          </div>
        )}

        {/* Filter chips */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
          {[
            { key: FILTER_MINE, label: 'Meine' },
            { key: FILTER_ALL,  label: 'Alle' },
            ...serviceFilters.map(s => ({ key: s, label: s })),
          ].map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors shrink-0 ${
                filter === key
                  ? 'bg-blue-500 border-blue-500 text-white'
                  : 'border-gray-300 text-gray-600 hover:border-gray-400'
              }`}
            >
              {label}
              {key === FILTER_MINE && ` (${entries.filter(e => e.staff_id === staffId).length})`}
              {key === FILTER_ALL  && ` (${entries.length})`}
            </button>
          ))}
        </div>

        {/* Current customer */}
        {current ? (
          <Card className="border border-blue-500/30 bg-blue-500/5">
            <div className="flex items-start justify-between mb-3">
              <div>
                <Badge variant="info">Aktuell</Badge>
                <p className="font-semibold mt-1">{entryTitle(current)}</p>
                <p className="text-sm text-gray-400">{serviceLabel(current)}</p>
              </div>
              <Badge variant="success">Dran</Badge>
            </div>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={handleNext}>Fertig — Nächster</Button>
              <Button variant="ghost" className="text-red-400" onClick={() => handleNoShow(current.id)}>
                No-Show
              </Button>
            </div>
          </Card>
        ) : (
          <NextUp next={next} onNext={handleNext} onCall={handleCall} />
        )}

        {/* Waiting list */}
        {others.length > 0 && (
          <div>
            <p className="text-xs text-gray-400 uppercase tracking-wide mb-2 px-1">
              Warteschlange · {waitingCount} wartend
            </p>
            <div className="space-y-2">
              {others.map(entry => (
                <Card key={entry.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-bold text-gray-500 w-5 shrink-0">{entry.place ?? '▸'}</span>
                      {entry.staff && (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: entry.staff.color }}
                          title={entry.staff.name}
                        />
                      )}
                      <div>
                        <p className="text-sm font-medium leading-tight">{entryTitle(entry)}</p>
                        <p className="text-xs text-gray-400">
                          {entry.staff_id === staffId ? 'Deine Lane' : entry.staff?.name || 'Pool'}
                          {' · '}{entry.status === QUEUE_STATUS.IN_SERVICE ? 'gerade dran' : waitLabel(entry)}
                        </p>
                      </div>
                    </div>
                    {entry.staff_id === staffId && (
                      <button
                        onClick={() => handleNoShow(entry.id)}
                        className="text-xs text-red-400 hover:text-red-300 px-2 py-1 shrink-0"
                      >
                        Entfernen
                      </button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {filtered.length === 0 && (
          <div className="text-center py-12 text-gray-400">
            <p className="text-4xl mb-3">☕</p>
            <p className="text-sm">
              {filter === FILTER_MINE ? 'Keine Kunden in deiner Lane' : 'Keine Kunden in der Warteschlange'}
            </p>
          </div>
        )}

      </div>

      {toast && <Toast message={toast.message} onDone={() => setToast(null)} />}
    </AppShell>
  )
}
