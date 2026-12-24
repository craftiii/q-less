import { useEffect, useState } from 'react'
import {
  deleteStaffMember, getStaffMember, saveStaffPhoto, suspendStaffMember, updateStaffMember,
} from '../services/staffService.js'
import { getServices } from '../services/catalogService.js'

/** One staff member with everything the owner can change */
export function useStaffMember(staffId, providerId) {
  const [member, setMember] = useState(null)
  const [services, setServices] = useState([])
  const [error, setError] = useState(null)

  const reload = () => getStaffMember(staffId).then(setMember)

  useEffect(() => {
    if (!providerId) return
    const failed = () => setError('Dieser Mitarbeiter konnte nicht geladen werden.')
    reload().catch(failed)
    getServices(providerId).then(setServices).catch(failed)
  }, [staffId, providerId])

  return {
    member, services, error, reload,
    // Services that were deleted since then must not block one of the three slots
    save: ({ name, bio, color, topServiceIds }) => updateStaffMember(staffId, {
      name: name.trim(), bio: bio.trim() || null, color,
      top_service_ids: topServiceIds.filter(id => services.some(s => s.id === id)),
    }).then(setMember),
    savePhoto: blob => saveStaffPhoto(member, blob).then(reload),
    toggleActive: () => updateStaffMember(staffId, { is_active: !member.is_active }).then(setMember),
    toggleSuspended: () => suspendStaffMember(staffId, !member.is_suspended).then(reload),
    remove: () => deleteStaffMember(member),
  }
}
