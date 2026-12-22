import { supabase } from './supabase.js'

/** Average wait of walk-ins in minutes — appointments do not queue, so they would distort it */
function averageWait(entries) {
  const waits = entries
    .filter(e => e.called_at && !e.scheduled_at)
    .map(e => (new Date(e.called_at) - new Date(e.checked_in_at)) / 60_000)
  if (waits.length === 0) return null
  return Math.round(waits.reduce((sum, w) => sum + w, 0) / waits.length)
}

export async function getTodayStats(providerId) {
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todayEnd = new Date()
  todayEnd.setHours(23, 59, 59, 999) // appointments of later days are already in the table

  const { data, error } = await supabase
    .from('queue_entries')
    .select('status, checked_in_at, called_at, scheduled_at, services(duration_min)')
    .eq('provider_id', providerId)
    .gte('checked_in_at', todayStart.toISOString())
    .lte('checked_in_at', todayEnd.toISOString())

  if (error) throw error

  const total     = data.length
  const done      = data.filter(e => e.status === 'done')
  const waiting   = data.filter(e => e.status === 'waiting').length
  const inService = data.filter(e => e.status === 'in_service').length
  const cancelled = data.filter(e => e.status === 'cancelled').length

  const avgWaitMin = averageWait(done)

  return { total, done: done.length, waiting, inService, cancelled, avgWaitMin }
}

export async function getStaffStats(staffId) {
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)

  const weekStart = new Date()
  weekStart.setDate(weekStart.getDate() - weekStart.getDay())
  weekStart.setHours(0, 0, 0, 0)

  const { data, error } = await supabase
    .from('queue_entries')
    .select('status, checked_in_at, called_at, scheduled_at, services(name, duration_min)')
    .eq('staff_id', staffId)
    .gte('checked_in_at', weekStart.toISOString())

  if (error) throw error

  const todayDone = data.filter(e =>
    e.status === 'done' && new Date(e.checked_in_at) >= todayStart
  )
  const weekDone = data.filter(e => e.status === 'done')

  const avgWaitMin = averageWait(todayDone)

  return {
    todayDone: todayDone.length,
    weekDone: weekDone.length,
    avgWaitMin,
  }
}
