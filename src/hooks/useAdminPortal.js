import { useCallback, useEffect, useState } from 'react'
import { approveSalon, listSalons, redeemSupportCode, updateLicense } from '../services/accessService.js'

/** Everything the platform admin can do without being inside a salon */
export function useAdminPortal() {
  const [salons, setSalons] = useState(null)
  const [error, setError] = useState(null)

  const reload = useCallback(() => listSalons().then(setSalons).catch(() => setError('Die Salons konnten nicht geladen werden.')), [])
  useEffect(() => { reload() }, [reload])

  return {
    salons, error,
    saveLicense: async (id, license) => { await updateLicense(id, license); await reload() },
    approve: async id => { await approveSalon(id); await reload() },
    enterSalon: async code => {
      if (!await redeemSupportCode(code)) throw new Error('Dieser Code stimmt nicht oder ist abgelaufen.')
      window.location.assign('/provider') // full load, so that every screen starts with this salon
    },
  }
}
