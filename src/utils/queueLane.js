import { QUEUE_STATUS } from '../config/constants.js'
import { formatTime } from './dateTime.js'

/** Who the server plan puts next in this lane, including "Egal" customers. staffId null = salon without staff */
export function nextInLane(entries, staffId) {
  return entries.find(e => e.status === QUEUE_STATUS.WAITING && e.lane_id === staffId && e.place === 1)
}

/** An appointment that has not started yet is only called on purpose, never by "Nächster" */
export function isUpcomingAppointment(entry) {
  return Boolean(entry?.scheduled_at) && new Date(entry.scheduled_at) > new Date()
}

export function entryTitle(entry) {
  return entry.scheduled_at
    ? `${formatTime(entry.scheduled_at)} · ${entry.customer_name}`
    : entry.services?.name
}

export function serviceLabel(entry) {
  const duration = `${entry.services?.duration_min} Min.`
  return entry.scheduled_at ? `${entry.services?.name} · ${duration}` : duration
}

export function waitLabel(entry) {
  if (entry.scheduled_at) return entry.services?.name
  return entry.wait_min < 1 ? 'Kann sofort dran' : `~${entry.wait_min} Min.`
}
