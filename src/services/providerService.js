import { supabase } from './supabase.js'
import { replaceImage } from './imageStore.js'

export async function getProviderByQrToken(qrToken) {
  const { data, error } = await supabase.rpc('get_provider_by_qr', { p_qr_token: qrToken })
  if (error) throw error
  if (!data) throw new Error('Diesen QR-Code kennen wir nicht.')
  return data
}

export async function getProvider(providerId) {
  const { data, error } = await supabase
    .from('providers')
    .select('*')
    .eq('id', providerId)
    .single()
  if (error) throw error
  return data
}

export async function updateProvider(providerId, updates) {
  const { data, error } = await supabase
    .from('providers')
    .update(updates)
    .eq('id', providerId)
    .select()
    .single()
  if (error) throw error
  return data
}

/** Banner on top of the customer screens, blob = null removes it. Returns the stored salon */
export async function saveBanner(provider, blob) {
  let stored
  await replaceImage({
    bucket: 'banners', folder: provider.id, oldPath: provider.banner_path, blob,
    persist: async path => { stored = await updateProvider(provider.id, { banner_path: path }) },
  })
  return stored
}
