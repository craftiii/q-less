import { useCallback, useEffect, useState } from 'react'
import { useAuthStore } from '../store/authStore.js'
import { createAppointment, getAppointments } from '../services/appointmentService.js'
import { removeFromQueue } from '../services/queueService.js'
import { getServices } from '../services/catalogService.js'
import { getActiveStaff } from '../services/staffService.js'

/** Appointments of one day plus everything the form needs. Staff members book for themselves only */
export function useAppointments(day) {
  const { user, role, staffProfile } = useAuthStore()
  const isAdmin = role === 'admin'
  const providerId = isAdmin ? user.id : staffProfile.provider_id
  const ownStaffId = isAdmin ? null : staffProfile.id

  const [appointments, setAppointments] = useState(null)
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

  useEffect(() => { setAppointments(null); reload() }, [reload])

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
    await reload()
  }

  async function cancel(id) {
    await removeFromQueue(id)
    await reload()
  }

  const canCancel = a => a.status === 'waiting' && (isAdmin || a.staff_id === ownStaffId)

  return { appointments, services, staff, isAdmin, error, create, cancel, canCancel }
}
