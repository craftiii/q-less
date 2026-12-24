import { useCallback, useEffect, useState } from 'react'
import { createAppointment, getAppointmentCounts, getAppointments } from '../services/appointmentService.js'
import { removeFromQueue } from '../services/queueService.js'
import { getServices } from '../services/catalogService.js'
import { getActiveStaff } from '../services/staffService.js'
import { useActingRole } from './useActingRole.js'
import { monthDays } from '../utils/dateTime.js'

/** Appointments of one day, counts for the calendar month and everything the form needs. Staff members book for themselves only */
export function useAppointments(day, month) {
  const { isAdmin, providerId, ownStaffId } = useActingRole()

  const [appointments, setAppointments] = useState(null)
  const [counts, setCounts] = useState({})
  const [services, setServices] = useState([])
  const [staff, setStaff] = useState([])
  const [error, setError] = useState(null)

  const reload = useCallback(async () => {
    try {
      setAppointments(await getAppointments(providerId, day))
      setError(null)
    } catch {
      setError('Termine konnten nicht geladen werden.')
    }
  }, [providerId, day])

  const reloadCounts = useCallback(async () => {
    if (!isAdmin) return
    const days = monthDays(month).filter(Boolean)
    try { setCounts(await getAppointmentCounts(providerId, days[0], days.at(-1))) } catch { setError('Der Kalender konnte nicht geladen werden.') }
  }, [providerId, isAdmin, month])

  useEffect(() => { setAppointments(null); reload() }, [reload])
  useEffect(() => { reloadCounts() }, [reloadCounts])

  useEffect(() => {
    const failed = () => setError('Leistungen oder Mitarbeiter konnten nicht geladen werden.')
    getServices(providerId).then(setServices).catch(failed)
    if (isAdmin) getActiveStaff(providerId).then(setStaff).catch(failed)
  }, [providerId, isAdmin])

  async function create({ customerName, serviceId, staffId, time }) {
    await createAppointment({
      providerId,
      serviceId,
      staffId: isAdmin ? staffId || null : ownStaffId,
      startsAt: new Date(`${day}T${time}`).toISOString(),
      customerName,
    })
    await Promise.all([reload(), reloadCounts()])
  }

  async function cancel(id) {
    await removeFromQueue(id)
    await Promise.all([reload(), reloadCounts()])
  }

  const canCancel = a => a.status === 'waiting' && (isAdmin || a.staff_id === ownStaffId)

  return { appointments, counts, services, staff, isAdmin, error, create, cancel, canCancel }
}
