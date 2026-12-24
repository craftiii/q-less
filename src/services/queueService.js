import { supabase } from './supabase.js'

export async function createEntry({ providerId, serviceId, customerToken, staffId = null, expert = false }) {
  const { data, error } = await supabase.rpc('check_in_customer', {
    p_provider_id:    providerId,
    p_service_id:     serviceId,
    p_customer_token: customerToken,
    p_staff_id:       staffId,
    p_expert:         expert,
  })
  if (error) throw error
  return data
}

export async function getEntry(customerToken) {
  const { data, error } = await supabase.rpc('get_customer_entry', { p_customer_token: customerToken })
  if (error) throw error
  if (!data) throw new Error('Entry not found')
  return data
}

/** Public: how many people are there and how long each staff member is busy */
export async function getSalonLoad(providerId) {
  const { data, error } = await supabase.rpc('get_salon_load', { p_provider_id: providerId })
  if (error) throw error
  return data
}

/** Today's queue for owner and staff, with place and wait time calculated by the server */
export async function getQueueBoard(providerId) {
  const { data, error } = await supabase.rpc('get_queue_board', { p_provider_id: providerId })
  if (error) throw error
  return data
}

export async function updateGeo({ customerToken, lat, lng }) {
  const { error } = await supabase.rpc('update_customer_geo', {
    p_customer_token: customerToken, p_lat: lat, p_lng: lng,
  })
  if (error) throw error
}

export async function markAlertSent(customerToken) {
  const { error } = await supabase.rpc('mark_alert_sent', { p_customer_token: customerToken })
  if (error) throw error
}

/** Finishes the current customer and calls the next one. Returns null if nobody fits right now */
export async function advanceQueue(providerId, staffId = null) {
  const { data, error } = await supabase.rpc('advance_queue', {
    p_provider_id: providerId,
    p_staff_id: staffId,
  })
  if (error) throw error
  return data
}

/** Calls one specific customer, e.g. an appointment that arrived early */
export async function callEntry(entryId, staffId = null) {
  const { error } = await supabase.rpc('call_queue_entry', { p_entry_id: entryId, p_staff_id: staffId })
  if (error) throw error
}

export async function cancelEntry(customerToken) {
  const { error } = await supabase.rpc('cancel_customer_entry', { p_customer_token: customerToken })
  if (error) throw error
}

export async function removeFromQueue(entryId) {
  const { error } = await supabase.rpc('remove_queue_entry', { p_entry_id: entryId })
  if (error) throw error
}

export async function reassignStaff(entryId, staffId) {
  const { error } = await supabase
    .from('queue_entries')
    .update({ staff_id: staffId })
    .eq('id', entryId)
  if (error) throw error
}
