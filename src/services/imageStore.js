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

/** Deletes every file below this folder, also in subfolders */
export async function emptyFolder(bucket, folder) {
  const files = supabase.storage.from(bucket)
  const { data, error } = await files.list(folder, { limit: 1000 })
  if (error) throw error
  // Subfolders come back without an id
  await Promise.all(data.filter(f => !f.id).map(f => emptyFolder(bucket, `${folder}/${f.name}`)))
  const paths = data.filter(f => f.id).map(f => `${folder}/${f.name}`)
  if (!paths.length) return
  const { error: removeError } = await files.remove(paths)
  if (removeError) throw removeError
}
