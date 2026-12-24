import { supabase } from './supabase.js'

async function rpc(name, params) {
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw error
  return data
}

/** Own profile with active tickets, favourites and history, null without a profile */
export const getMyCustomer = () => rpc('get_my_customer')
/** The invite code is only needed for a new account */
export const saveMyCustomer = (name, customerToken, inviteCode) => rpc('save_my_customer', { p_name: name, p_customer_token: customerToken, p_invite_code: inviteCode || null })
export const setMyFavorite = (qrToken, on) => rpc('set_my_favorite', { p_qr_token: qrToken, p_on: on })
export const deleteMyCustomer = () => rpc('delete_my_customer')

export const searchSalons = query => rpc('search_salons', { p_query: query })

/** Empty unless at least two salons are close */
export const getSalonsNearby = (lat, lng) => rpc('get_salons_nearby', { p_lat: lat, p_lng: lng })
