import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useActingRole } from '../../hooks/useActingRole.js'
import { useHistory, useStats } from '../../hooks/useStats.js'
import { getStaff } from '../../services/staffService.js'
import { toDay } from '../../utils/dateTime.js'
import { PERIODS, customersLabel, periodRange } from '../../utils/stats.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { DayPicker } from '../../components/ui/DayPicker.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { HistoryList } from '../../components/stats/HistoryList.jsx'
import { StatsOverview } from '../../components/stats/StatsOverview.jsx'

function Loaded({ state, children }) {
  if (state.error) return <p className="py-8 text-center text-red-700" role="alert">Die Zahlen konnten nicht geladen werden.</p>
  if (!state.data) return <div className="flex justify-center py-10"><Spinner /></div>
  return <div className={state.loading ? 'opacity-50' : ''}>{children(state.data)}</div>
}

function Overview({ providerId, staffId }) {
  const [period, setPeriod] = useState(PERIODS[0])
  const state = useStats(providerId, { ...periodRange(period), staffId })
  return (
    <>
      <div className="flex gap-2">
        {PERIODS.map(p => (
          <button key={p.key} aria-pressed={p === period} onClick={() => setPeriod(p)} className={`chip ${p === period ? 'chip-on' : 'chip-off'}`}>{p.label}</button>
        ))}
      </div>
      <Loaded state={state}>{stats => <StatsOverview stats={stats} period={period} />}</Loaded>
    </>
  )
}

function History({ providerId, staffId, showStaff }) {
  const [day, setDay] = useState(toDay())
  const state = useHistory(providerId, day, staffId)
  return (
    <>
      <DayPicker day={day} onChange={setDay} max={toDay()} />
      <Loaded state={state}>
        {entries => (
          <div className="mx-auto max-w-2xl space-y-3">
            {entries.length > 0 && <p className="text-center text-gray-600">{customersLabel(entries.filter(e => e.kind === 'done').length)} geschafft</p>}
            <HistoryList entries={entries} showStaff={showStaff} />
          </div>
        )}
      </Loaded>
    </>
  )
}

/** Numbers and history. The owner sees the salon or one person, staff members see themselves */
export default function StatsPage() {
  const navigate = useNavigate()
  const { isAdmin, providerId, ownStaffId } = useActingRole()
  const [tab, setTab] = useState('overview')
  const [staff, setStaff] = useState([])
  const [chosen, setChosen] = useState(null) // null = whole salon
  const staffId = isAdmin ? chosen : ownStaffId

  useEffect(() => {
    if (isAdmin) getStaff(providerId).then(setStaff).catch(console.error)
  }, [isAdmin, providerId])

  return (
    <AppShell wide>
      <Header title={isAdmin ? 'Statistik' : 'Meine Zahlen'} onBack={isAdmin ? () => navigate('/provider/settings') : undefined} />
      <div className="flex-1 space-y-4 px-4 py-5">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-gray-200 p-1">
          {[['overview', 'Überblick'], ['history', 'Verlauf']].map(([key, label]) => (
            <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}
              className={`min-h-11 rounded-lg font-semibold ${tab === key ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-600'}`}>{label}</button>
          ))}
        </div>

        {isAdmin && staff.length > 1 && (
          <div className="flex gap-2 overflow-x-auto scrollbar-hide">
            {[{ id: null, name: 'Ganzer Salon' }, ...staff].map(m => (
              <button key={m.id ?? 'all'} aria-pressed={chosen === m.id} onClick={() => setChosen(m.id)} className={`chip ${chosen === m.id ? 'chip-on' : 'chip-off'}`}>{m.name}</button>
            ))}
          </div>
        )}

        {tab === 'overview'
          ? <Overview providerId={providerId} staffId={staffId} />
          : <History providerId={providerId} staffId={staffId} showStaff={!staffId} />}
      </div>
      <BottomNav staff={!isAdmin} />
    </AppShell>
  )
}
