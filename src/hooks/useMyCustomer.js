import { useCallback, useEffect, useState } from 'react'
import { deleteMyCustomer, getMyCustomer, saveMyCustomer, setMyFavorite } from '../services/customerService.js'
import { supabase } from '../services/supabase.js'
import { useAuthStore } from '../store/authStore.js'
import { getOrCreateCustomerToken } from '../utils/qrCodeHelper.js'

/** Own customer profile. customer is undefined while loading, null if there is none yet */
export function useMyCustomer() {
  const user = useAuthStore(s => s.user)
  const [customer, setCustomer] = useState(undefined)
  const [error, setError] = useState(null)

  const reload = useCallback(async () => {
    if (!user) { setCustomer(null); return }
    try { setCustomer(await getMyCustomer()) } catch (e) { console.error(e); setError('Dein Profil konnte nicht geladen werden.') }
  }, [user?.id])
  useEffect(() => { reload() }, [reload])

  return {
    customer, error,
    save: async name => { await saveMyCustomer(name, getOrCreateCustomerToken()); await reload() },
    setFavorite: async (qrToken, on) => { await setMyFavorite(qrToken, on); await reload() },
    // The login may be gone as well, so only this device signs out
    remove: async () => { await deleteMyCustomer(); await supabase.auth.signOut({ scope: 'local' }) },
  }
}
