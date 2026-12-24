import { supabase } from './supabase.js'

async function rpc(name, params) {
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw error
  return data
}

/** { platform_admin, support: { provider_id, expires_at } | null } */
export const getMyAccess = () => rpc('get_my_access')

// Platform admin
export const listSalons = () => rpc('admin_list_salons')
export const updateLicense = (salonId, { planType, licensedUntil, isBlocked, note }) => rpc('admin_update_license', {
  p_provider_id: salonId, p_plan_type: planType, p_licensed_until: licensedUntil || null, p_is_blocked: isBlocked, p_note: note,
})
/** New salon, or a new name of an approved one */
export const approveSalon = salonId => rpc('admin_approve_salon', { p_provider_id: salonId })
/** Returns the salon id, null if the code is wrong */
export const redeemSupportCode = code => rpc('redeem_support_code', { p_code: code })

// Owner
export const createSupportCode = () => rpc('create_support_code')
export const getSupportStatus = () => rpc('get_support_status')

/** Ends a running access. Works for both sides */
export const endSupportAccess = () => rpc('end_support_access')
