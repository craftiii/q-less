import { formatTime } from './dateTime.js'

/** 0–100. Never full while it is still running, the end is only an estimate */
export function progressPercent({ starts_at, ends_at }, now) {
  const start = new Date(starts_at), end = new Date(ends_at)
  return Math.round(Math.min(96, Math.max(3, ((now - start) / (end - start)) * 100)))
}

export function minutesLeft({ ends_at }, now) {
  return Math.max(1, Math.ceil((new Date(ends_at) - now) / 60_000))
}

/** One line about how busy a staff member is */
export function laneLabel(lane) {
  if (lane.free_in_min > 0) return `ca. ${lane.free_in_min} Min. Wartezeit`
  if (lane.next_appointment_at) return `Frei bis ${formatTime(lane.next_appointment_at)}`
  return 'Gerade frei'
}

export function peopleLabel(count) {
  return count === 1 ? '1 Person' : `${count} Personen`
}

/** Waiting customers may still be on their way, so this is not the number of people in the room */
export const peopleInQueue = load => load.waiting + load.in_service
