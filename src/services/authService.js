import { supabase } from './supabase.js'
import { emptyFolder } from './imageStore.js'

/** Signs out this device only. The tablet in the salon stays signed in */
export function signOut() {
  return supabase.auth.signOut({ scope: 'local' })
}

/** Deletes the own salon with everything in it, and the login. The DB checks password sign-in and name again */
export async function deleteMySalon({ user, salonName, password }) {
  const { error } = await supabase.auth.signInWithPassword({ email: user.email, password })
  if (error) throw new Error(error.code === 'invalid_credentials' ? 'Das Passwort stimmt nicht.' : 'Das hat nicht geklappt. Bitte noch einmal versuchen.')
  // Files first: they can only be deleted as long as the salon exists
  try {
    await Promise.all(['avatars', 'banners'].map(bucket => emptyFolder(bucket, user.id)))
  } catch (e) {
    console.error(e)
    throw new Error('Die Bilder konnten nicht gelöscht werden. Bitte noch einmal versuchen.')
  }
  const { error: deleteError } = await supabase.rpc('delete_my_salon', { p_name: salonName })
  if (deleteError) throw new Error(deleteError.code === 'P0001' ? deleteError.message : 'Der Salon konnte nicht gelöscht werden.')
  await signOut()
}
