import { supabase } from './supabase.js'

async function rpc(name, params) {
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw error
  return data
}

/** Own profile with active tickets, favourites and history, null without a profile */
export const getMyCustomer = () => rpc('get_my_customer')
export const saveMyCustomer = (name, customerToken) => rpc('save_my_customer', { p_name: name, p_customer_token: customerToken })
export const setMyFavorite = (qrToken, on) => rpc('set_my_favorite', { p_qr_token: qrToken, p_on: on })
export const deleteMyCustomer = () => rpc('delete_my_customer')

export const searchSalons = query => rpc('search_salons', { p_query: query })

/** Empty unless at least two salons are close */
export const getSalonsNearby = (lat, lng) => rpc('get_salons_nearby', { p_lat: lat, p_lng: lng })

export async function signUpCustomer(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) {
    if (error.code === 'user_already_exists') throw new Error('Zu dieser E-Mail gibt es schon ein Konto. Bitte einloggen.')
    if (error.code === 'weak_password') throw new Error('Das Passwort ist zu schwach.')
    throw new Error('Das Konto konnte nicht angelegt werden.')
  }
  return data.session
}
