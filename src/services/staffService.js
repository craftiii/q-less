import { supabase } from './supabase.js'
import { setPassword } from './authService.js'
import { saveAvatar } from './avatarService.js'

export async function getStaff(providerId) {
  const { data, error } = await supabase
    .from('staff')
    .select('*')
    .eq('provider_id', providerId)
    .order('created_at')
  if (error) throw error
  return data
}

export async function getStaffMember(staffId) {
  const { data, error } = await supabase.from('staff').select('*').eq('id', staffId).single()
  if (error) throw error
  return data
}

export async function getActiveStaff(providerId) {
  const { data, error } = await supabase
    .from('staff')
    .select('*')
    .eq('provider_id', providerId)
    .eq('is_active', true)
    .order('created_at')
  if (error) throw error
  return data
}

/** Public (anon-safe) staff list for check-in */
export async function getPublicStaff(providerId) {
  const { data, error } = await supabase.rpc('get_public_staff', { p_provider_id: providerId })
  if (error) throw error
  return data
}

export async function createStaffMember({ providerId, name, color = '#0ea5e9', canSelfManage = false }) {
  const { data, error } = await supabase
    .from('staff')
    .insert({ provider_id: providerId, name, color, can_self_manage: canSelfManage })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateStaffMember(staffId, updates) {
  const { data, error } = await supabase
    .from('staff')
    .update(updates)
    .eq('id', staffId)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function suspendStaffMember(staffId, suspended) {
  const { error } = await supabase.from('staff').update({ is_suspended: suspended }).eq('id', staffId)
  if (error) throw error
}

/** Staff logins are managed by the edge function — creating or resetting them needs the service key */
async function callStaffAccount(payload) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/invite-staff`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session?.access_token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error ?? 'Das hat nicht geklappt. Bitte noch einmal versuchen.')
  }
}

export const createStaffLogin = (staffId, username, password) =>
  callStaffAccount({ mode: 'create', staff_id: staffId, username, password })

export const resetStaffPassword = (staffId, password) =>
  callStaffAccount({ mode: 'reset', staff_id: staffId, password })

export const saveStaffPhoto = (member, blob) =>
  saveAvatar(member, blob, path => updateStaffMember(member.id, { avatar_path: path }))

async function staffRpc(name, params) {
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw new Error(error.code === 'P0001' ? error.message : 'Das hat nicht geklappt. Bitte noch einmal versuchen.')
  return data
}

/** { code, expires_at }, for a person who already has a Q-Less account */
export const createStaffCode = staffId => staffRpc('create_staff_code', { p_staff_id: staffId })

/** { salon, name } */
export async function redeemStaffCode(code) {
  const joined = await staffRpc('redeem_staff_code', { p_code: code })
  if (!joined) throw new Error('Dieser Code stimmt nicht oder ist abgelaufen.')
  return joined
}

/** The account stays with the person, only the job ends. For the owner and the person */
export const unlinkStaffAccount = staffId => staffRpc('unlink_staff_account', { p_staff_id: staffId })

export async function deleteStaffMember(member) {
  // The photo first: without the staff row nobody is allowed to delete it any more
  if (member.avatar_path) await saveStaffPhoto(member, null)
  await callStaffAccount({ mode: 'delete', staff_id: member.id })
}

export async function changeMyStaffPassword(password) {
  await setPassword(password)
  const { error: confirmError } = await supabase.rpc('confirm_my_password_change')
  if (confirmError) throw new Error('Passwort gespeichert, aber die Bestätigung fehlt. Bitte neu anmelden.')
}

/** Own staff card of the person who is logged in, null without one */
export async function getMyStaffProfile() {
  const { data, error } = await supabase.rpc('get_my_staff_profile')
  if (error) throw error
  return data?.id ? data : null
}

/** Owner: this card is me. null = none */
export async function setMyStaffCard(staffId) {
  const { error } = await supabase.rpc('set_my_staff_card', { p_staff_id: staffId })
  if (error) throw error
}

export async function setMyPool(takesPool) {
  const { error } = await supabase.rpc('set_my_pool', { p_takes_pool: takesPool })
  if (error) throw error
}

export async function updateMyStaffProfile({ name, bio, topServiceIds, avatarPath }) {
  const { data, error } = await supabase.rpc('update_my_staff_profile', {
    p_name: name, p_bio: bio, p_top_service_ids: topServiceIds, p_avatar_path: avatarPath,
  })
  if (error) throw error
  return data
}

/** Saves only the photo, the rest of the profile stays as stored. Returns the stored profile */
export async function saveMyPhoto(profile, blob) {
  let stored
  await saveAvatar(profile, blob, async path => {
    stored = await updateMyStaffProfile({
      name: profile.name, bio: profile.bio, topServiceIds: profile.top_service_ids, avatarPath: path,
    })
  })
  return stored
}
