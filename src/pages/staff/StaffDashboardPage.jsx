import { useEffect, useState, useMemo } from 'react'
import { Coffee, LogOut } from 'lucide-react'
import { supabase } from '../../services/supabase.js'
import { useAuthStore } from '../../store/authStore.js'
import { advanceQueue, callEntry, getQueueBoard, removeFromQueue } from '../../services/queueService.js'
import { useStats } from '../../hooks/useStats.js'
import { toDay } from '../../utils/dateTime.js'
import { minutesLabel, weekStart } from '../../utils/stats.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { ViewSwitch } from '../../components/layout/ViewSwitch.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { StatStrip } from '../../components/ui/StatStrip.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { Toast } from '../../components/ui/Toast.jsx'
import { CurrentTicket } from '../../components/queue/CurrentTicket.jsx'
import { NextUp } from '../../components/queue/NextUp.jsx'
import { entryTitle, nextInLane, waitLabel } from '../../utils/queueLane.js'
import { QUEUE_REFRESH_INTERVAL, QUEUE_STATUS } from '../../config/constants.js'

const FILTER_ALL  = 'all'
const FILTER_MINE = 'mine'

export default function StaffDashboardPage() {
  const { staffProfile } = useAuthStore()

  const [entries, setEntries]   = useState([])
  const [finished, setFinished] = useState(0) // counts up to refresh the numbers
  const [loading, setLoading]   = useState(true)
  const [filter, setFilter]     = useState(FILTER_MINE)
  const [toast, setToast]       = useState(null)

  const providerId = staffProfile?.provider_id
  const staffId    = staffProfile?.id

  const today = useStats(providerId, { from: toDay(), to: toDay(), staffId }, finished).data
  const week  = useStats(providerId, { from: weekStart(), to: toDay(), staffId }, finished).data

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
      setFinished(n => n + 1)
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
          <button onClick={() => supabase.auth.signOut()} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2.5 -mr-2.5 text-sm font-semibold hover:bg-white/15">
            <LogOut size={18} aria-hidden="true" />Abmelden
          </button>
        }
      />

      {today && week && (
        <StatStrip items={[
          { label: 'Heute', value: today.customers },
          { label: 'Diese Woche', value: week.customers },
          { label: 'Ø Warten', value: minutesLabel(today.avg_wait) },
        ]} />
      )}

      <ViewSwitch />
      <div className="px-4 py-5 space-y-4">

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
              className={`chip ${filter === key ? 'chip-on' : 'chip-off'}`}
            >
              {label}
              {key === FILTER_MINE && ` (${entries.filter(e => e.staff_id === staffId).length})`}
              {key === FILTER_ALL  && ` (${entries.length})`}
            </button>
          ))}
        </div>

        {/* Current customer */}
        {current ? (
          <CurrentTicket entry={current}>
            <Button className="w-full" onClick={handleNext}>Fertig, Nächster</Button>
            <button className="min-h-11 text-sm font-semibold underline underline-offset-4" onClick={() => handleNoShow(current.id)}>
              Nicht erschienen
            </button>
          </CurrentTicket>
        ) : (
          <NextUp next={next} onNext={handleNext} onCall={handleCall} />
        )}

        {/* Waiting list */}
        {others.length > 0 && (
          <div>
            <p className="section-label mb-2 px-1">
              Warteschlange · {waitingCount} wartend
            </p>
            <div className="space-y-2">
              {others.map(entry => (
                <Card key={entry.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-2xl font-extrabold text-brand-500 w-8 text-center shrink-0 tabular-nums">{entry.place ?? '▸'}</span>
                      {entry.staff && (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: entry.staff.color }}
                          title={entry.staff.name}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold leading-tight">{entryTitle(entry)}</p>
                        <p className="text-sm text-gray-500">
                          {entry.staff_id === staffId ? 'Bei dir' : entry.staff?.name || 'Egal'}
                          {' · '}{entry.status === QUEUE_STATUS.IN_SERVICE ? 'gerade dran' : waitLabel(entry)}
                        </p>
                      </div>
                    </div>
                    {entry.staff_id === staffId && (
                      <button
                        onClick={() => handleNoShow(entry.id)}
                        className="row-action text-red-700 shrink-0 -mr-2"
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
          <div className="text-center py-12 text-gray-500">
            <Coffee size={40} className="mx-auto mb-3" aria-hidden="true" />
            <p>
              {filter === FILTER_MINE ? 'Bei dir wartet gerade niemand' : 'Gerade wartet niemand'}
            </p>
          </div>
        )}

      </div>

      {toast && <Toast message={toast.message} onDone={() => setToast(null)} />}
      <BottomNav staff />
    </AppShell>
  )
}
