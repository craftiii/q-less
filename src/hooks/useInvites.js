import { useCallback, useEffect, useState } from 'react'
import { createInvite, createMyInviteCode, deleteInvite, getMyInvite, listInvites, setPromoter } from '../services/inviteService.js'

/** Admin: all codes and everybody who may invite */
export function useInvites() {
  const [invites, setInvites] = useState(null)
  const [error, setError] = useState(null)
  const reload = useCallback(() => listInvites().then(setInvites).catch(() => setError('Die Einladungen konnten nicht geladen werden.')), [])
  useEffect(() => { reload() }, [reload])
  return {
    invites, error,
    create: async (note, maxUses) => { await createInvite(note, maxUses); await reload() },
    remove: async id => { await deleteInvite(id); await reload() },
    setPromoter: async (email, maxUses) => { await setPromoter(email, maxUses); await reload() },
  }
}

/** Own code of somebody the admin allowed to invite. invite is null for everybody else */
export function useMyInvite() {
  const [invite, setInvite] = useState(null)
  const reload = useCallback(() => getMyInvite().then(setInvite).catch(console.error), [])
  useEffect(() => { reload() }, [reload])
  return { invite, renew: async () => { await createMyInviteCode(); await reload() } }
}
