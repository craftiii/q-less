import { supabase } from './supabase.js'

async function rpc(name, params) {
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw error
  return data
}

/** Works without a login. The code is only used up when the profile is created */
export const checkInviteCode = code => rpc('check_invite_code', { p_code: code })

/** Somebody who is in already needs no code, for example after deleting only the profile */
export const isInvited = () => rpc('is_invited')

/** { code, uses, max_uses, coins }, null for people who may not invite */
export const getMyInvite = () => rpc('get_my_invite')
/** Replaces the old code */
export const createMyInviteCode = () => rpc('create_my_invite_code')

// Platform admin
/** { codes, promoters } */
export const listInvites = () => rpc('admin_list_invites')
export const createInvite = (note, maxUses) => rpc('admin_create_invite', { p_note: note, p_max_uses: maxUses })
export const deleteInvite = id => rpc('admin_delete_invite', { p_id: id })
/** maxUses counts all invitations of this person, 0 stops them */
export const setPromoter = (email, maxUses) => rpc('admin_set_promoter', { p_email: email, p_max_uses: maxUses })
