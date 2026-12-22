import { useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useAppointments } from '../../hooks/useAppointments.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { AppointmentForm } from '../../components/appointments/AppointmentForm.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { Toast } from '../../components/ui/Toast.jsx'
import { addDays, formatDay, formatTime, toDay } from '../../utils/dateTime.js'

const statusBadge = { in_service: ['green', 'Dran'], done: ['blue', 'Fertig'] }

export default function AppointmentsPage() {
  const [day, setDay] = useState(toDay())
  const [formOpen, setFormOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const { appointments, services, staff, isAdmin, error, create, cancel, canCancel } = useAppointments(day)

  async function handleCancel(appointment) {
    if (!window.confirm(`Termin von ${appointment.customer_name} um ${formatTime(appointment.scheduled_at)} absagen?`)) return
    try {
      await cancel(appointment.id)
      setToast('Termin abgesagt')
    } catch {
      setToast('Das hat nicht geklappt')
    }
  }

  return (
    <AppShell>
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
      <Header title="Termine" />
      <div className="flex-1 px-4 py-5 space-y-4">

        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" aria-label="Tag zurück" onClick={() => setDay(addDays(day, -1))} className="px-3"><ChevronLeft size={26} /></Button>
          <label className="relative text-center text-xl font-bold cursor-pointer">
            {formatDay(day)}
            <input type="date" aria-label="Tag wählen" value={day} onChange={e => e.target.value && setDay(e.target.value)}
              onClick={e => e.target.showPicker?.()}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
          </label>
          <Button variant="ghost" aria-label="Tag vor" onClick={() => setDay(addDays(day, 1))} className="px-3"><ChevronRight size={26} /></Button>
        </div>

        {formOpen ? (
          <AppointmentForm services={services} staff={staff} onSubmit={create} onClose={() => setFormOpen(false)} />
        ) : (
          day >= toDay() && <Button className="w-full" onClick={() => setFormOpen(true)}><Plus size={20} aria-hidden="true" />Termin eintragen</Button>
        )}

        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        {!appointments && !error && <div className="flex justify-center py-8"><Spinner /></div>}
        {appointments?.length === 0 && <p className="text-center text-gray-500 py-8">Keine Termine</p>}

        <div className="space-y-2">
          {appointments?.map(a => (
            <Card key={a.id} className="py-3 flex items-center gap-3">
              <span className="text-xl font-extrabold text-brand-500 shrink-0 tabular-nums">{formatTime(a.scheduled_at)}</span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{a.customer_name}</p>
                <p className="text-sm text-gray-500">
                  {a.services.name} · {a.services.duration_min} Min.
                  {a.staff && ` · ${a.staff.name}`}
                </p>
              </div>
              {statusBadge[a.status] && <Badge color={statusBadge[a.status][0]}>{statusBadge[a.status][1]}</Badge>}
              {canCancel(a) && (
                <button className="row-action text-red-700 shrink-0 -mr-2" onClick={() => handleCancel(a)}>Absagen</button>
              )}
            </Card>
          ))}
        </div>
      </div>
      <BottomNav staff={!isAdmin} />
    </AppShell>
  )
}
