import { useLocation } from 'react-router-dom'
import { useAuthStore } from '../store/authStore.js'
import { useProviderStore } from '../store/providerStore.js'

/** Owner or staff member? An owner in the staff view (/staff) counts as staff member */
export function useActingRole() {
  const { pathname } = useLocation()
  const { role, staffProfile } = useAuthStore()
  const provider = useProviderStore(s => s.provider)
  const isAdmin = role === 'admin' && !pathname.startsWith('/staff')
  return {
    isAdmin,
    providerId: isAdmin ? provider.id : staffProfile.provider_id,
    ownStaffId: isAdmin ? null : staffProfile.id,
  }
}
