import { supabase } from './supabase.js'

/** All appointments of one day ('YYYY-MM-DD') */
export async function getAppointments(providerId, day) {
  const { data, error } = await supabase.rpc('get_appointments', { p_provider_id: providerId, p_day: day })
  if (error) throw error
  return data
}

export async function createAppointment({ providerId, serviceId, staffId, startsAt, customerName }) {
  const { data, error } = await supabase.rpc('create_appointment', {
    p_provider_id:   providerId,
    p_service_id:    serviceId,
    p_staff_id:      staffId,
    p_starts_at:     startsAt,
    p_customer_name: customerName,
  })
  if (error) throw error
  return data
}

/** { 'YYYY-MM-DD': number of appointments }, days without appointments are missing */
export async function getAppointmentCounts(providerId, from, to) {
  const { data, error } = await supabase.rpc('get_appointment_counts', { p_provider_id: providerId, p_from: from, p_to: to })
  if (error) throw error
  return data
}
