import { supabase } from './supabase.js'

export const publicUrl = (bucket, path) =>
  path ? supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl : null

/**
 * Puts a JPEG in place of oldPath, blob = null only removes it.
 * persist(path) stores the new path; the old file is deleted only after that worked.
 */
export async function replaceImage({ bucket, folder, oldPath, blob, persist }) {
  const files = supabase.storage.from(bucket)
  let path = null
  if (blob) {
    path = `${folder}/${crypto.randomUUID()}.jpg`
    const { error } = await files.upload(path, blob, { contentType: 'image/jpeg' })
    if (error) throw new Error('Das Bild konnte nicht hochgeladen werden.')
  }
  try {
    await persist(path)
  } catch (e) {
    if (path) await files.remove([path])
    throw e
  }
  if (oldPath) await files.remove([oldPath])
}
