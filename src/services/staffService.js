import { supabase } from './supabase.js'

export async function getStaff(providerId) {
  const { data, error } = await supabase
    .from('staff')
    .select('*')
    .eq('provider_id', providerId)
    .order('created_at')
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

/** Public (anon-safe) staff list for check-in — id, name and color only */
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

export const inviteStaffMember = (staffId, email) =>
  callStaffAccount({ mode: 'invite', staff_id: staffId, email })

export const deleteStaffMember = (staffId) =>
  callStaffAccount({ mode: 'delete', staff_id: staffId })

export async function changeMyStaffPassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    if (error.code === 'same_password') throw new Error('Bitte ein anderes Passwort als das bisherige wählen.')
    if (error.code === 'weak_password') throw new Error('Das Passwort ist zu schwach.')
    throw new Error('Das Passwort konnte nicht gespeichert werden.')
  }
  const { error: confirmError } = await supabase.rpc('confirm_my_password_change')
  if (confirmError) throw new Error('Passwort gespeichert, aber die Bestätigung fehlt. Bitte neu anmelden.')
}

export async function updateMyStaffProfile({ name, bio, specialties }) {
  const { data, error } = await supabase.rpc('update_my_staff_profile', {
    p_name: name, p_bio: bio, p_specialties: specialties,
  })
  if (error) throw error
  return data
}

export async function getShortestQueueStaff(providerId) {
  const { data, error } = await supabase
    .rpc('get_shortest_queue_staff', { p_provider_id: providerId })
  if (error) throw error
  return data
}
