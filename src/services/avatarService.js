import { supabase } from './supabase.js'

const BUCKET = 'avatars'

export function avatarUrl(path) {
  return path ? supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null
}

/**
 * Replaces the photo of a staff member, blob = null removes it.
 * persist(path) stores the new path; the old file is deleted only after that worked.
 */
export async function saveAvatar(member, blob, persist) {
  let path = null
  if (blob) {
    path = `${member.provider_id}/${member.id}/${crypto.randomUUID()}.jpg`
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' })
    if (error) throw new Error('Das Foto konnte nicht hochgeladen werden.')
  }
  try {
    await persist(path)
  } catch (e) {
    if (path) await supabase.storage.from(BUCKET).remove([path])
    throw e
  }
  if (member.avatar_path) await supabase.storage.from(BUCKET).remove([member.avatar_path])
}
