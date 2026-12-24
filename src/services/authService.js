import { supabase } from './supabase.js'

/** Signs out this device only. The tablet in the salon stays signed in */
export function signOut() {
  return supabase.auth.signOut({ scope: 'local' })
}
