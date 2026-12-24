import { useEffect, useState } from 'react'
import {
  deleteStaffMember, getMyStaffProfile, getStaffMember, saveStaffPhoto, setMyStaffCard, suspendStaffMember, unlinkStaffAccount, updateStaffMember,
} from '../services/staffService.js'
import { getServices } from '../services/catalogService.js'
import { useAuthStore } from '../store/authStore.js'

/** One staff member with everything the owner can change */
export function useStaffMember(staffId, providerId) {
  const setStaffProfile = useAuthStore(s => s.setStaffProfile)
  const [member, setMember] = useState(null)
  const [services, setServices] = useState([])
  const [error, setError] = useState(null)

  // The owner's own card is also the profile of the staff view
  function store(stored) {
    setMember(stored)
    if (useAuthStore.getState().staffProfile?.id === stored.id) setStaffProfile(stored)
  }
  const reload = () => getStaffMember(staffId).then(store)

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
    }).then(store),
    savePhoto: blob => saveStaffPhoto(member, blob).then(reload),
    toggleActive: () => updateStaffMember(staffId, { is_active: !member.is_active }).then(store),
    toggleSuspended: () => suspendStaffMember(staffId, !member.is_suspended).then(reload),
    unlink: () => unlinkStaffAccount(staffId).then(reload),
    setPool: changes => updateStaffMember(staffId, changes).then(store),
    linkMe: async on => {
      await setMyStaffCard(on ? staffId : null)
      setStaffProfile(await getMyStaffProfile())
      await reload()
    },
    remove: () => deleteStaffMember(member),
  }
}
