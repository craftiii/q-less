import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppointments } from '../../hooks/useAppointments.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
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
  const navigate = useNavigate()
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
      <Header title="Termine" onBack={() => navigate(isAdmin ? '/provider' : '/staff')} />
      <div className="flex-1 p-4 space-y-4 pb-10">

        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" aria-label="Tag zurück" onClick={() => setDay(addDays(day, -1))}>←</Button>
          <label className="relative text-center font-semibold cursor-pointer">
            {formatDay(day)}
            <input type="date" aria-label="Tag wählen" value={day} onChange={e => e.target.value && setDay(e.target.value)}
              onClick={e => e.target.showPicker?.()}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
          </label>
          <Button variant="ghost" aria-label="Tag vor" onClick={() => setDay(addDays(day, 1))}>→</Button>
        </div>

        {formOpen ? (
          <AppointmentForm services={services} staff={staff} onSubmit={create} onClose={() => setFormOpen(false)} />
        ) : (
          day >= toDay() && <Button className="w-full" onClick={() => setFormOpen(true)}>Termin eintragen</Button>
        )}

        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        {!appointments && !error && <div className="flex justify-center py-8"><Spinner /></div>}
        {appointments?.length === 0 && <p className="text-center text-gray-400 py-8 text-sm">Keine Termine</p>}

        <div className="space-y-2">
          {appointments?.map(a => (
            <Card key={a.id} className="py-3 flex items-center gap-3">
              <span className="font-bold text-sm shrink-0">{formatTime(a.scheduled_at)}</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{a.customer_name}</p>
                <p className="text-xs text-gray-400 truncate">
                  {a.services.name} · {a.services.duration_min} Min.
                  {a.staff && ` · ${a.staff.name}`}
                </p>
              </div>
              {statusBadge[a.status] && <Badge color={statusBadge[a.status][0]}>{statusBadge[a.status][1]}</Badge>}
              {canCancel(a) && (
                <button className="text-xs text-red-500 px-2 py-1 shrink-0" onClick={() => handleCancel(a)}>Absagen</button>
              )}
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  )
}
