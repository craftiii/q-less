import { supabase } from './supabase.js'

/** Numbers of a period, days as 'YYYY-MM-DD'. Staff members only get their own (staffId required) */
export async function getStats(providerId, { from, to, staffId = null }) {
  const { data, error } = await supabase.rpc('get_stats', {
    p_provider_id: providerId, p_from: from, p_to: to, p_staff_id: staffId,
  })
  if (error) throw error
  return data
}

/** Everything that was finished or cancelled on one day, latest first */
export async function getHistory(providerId, day, staffId = null) {
  const { data, error } = await supabase.rpc('get_history', {
    p_provider_id: providerId, p_day: day, p_staff_id: staffId,
  })
  if (error) throw error
  return data
}
