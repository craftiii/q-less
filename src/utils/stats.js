import { addDays, toDay } from './dateTime.js'

export const PERIODS = [
  { key: 'today', label: 'Heute',   days: 1 },
  { key: 'week',  label: '7 Tage',  days: 7,  before: 'in den 7 Tagen davor' },
  { key: 'month', label: '30 Tage', days: 30, before: 'in den 30 Tagen davor' },
]

export function periodRange({ days }) {
  const to = toDay()
  return { from: addDays(to, 1 - days), to }
}

/** Monday of the current week */
export function weekStart() {
  return addDays(toDay(), -((new Date().getDay() + 6) % 7))
}

export const minutesLabel = minutes => (minutes == null ? '–' : `${minutes} Min.`)

export function hoursLabel(minutes) {
  if (minutes < 60) return `${minutes} Min.`
  return `${(minutes / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Std.`
}

/** Columns for the busiest hours, without holes in between */
export function hourColumns(byHour) {
  if (byHour.length === 0) return []
  const first = byHour[0].hour, last = byHour.at(-1).hour
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const hour = first + i
    return { key: hour, tick: String(hour), name: `${hour} bis ${hour + 1} Uhr`, value: byHour.find(h => h.hour === hour)?.count ?? 0 }
  })
}

export function dayColumns(byDay) {
  const short = byDay.length <= 7
  return byDay.map(({ day, count }, i) => {
    const date = new Date(`${day}T12:00`)
    return {
      key: day, value: count,
      tick: short ? date.toLocaleDateString('de-DE', { weekday: 'short' }) : (byDay.length - 1 - i) % 7 === 0 ? `${date.getDate()}.${date.getMonth() + 1}.` : '',
      name: date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' }),
    }
  })
}

const MIN_MEASURED = 3 // fewer measurements say nothing about the planned time

/** Hint when a service really takes clearly longer or shorter than planned */
export function durationHint({ avg_min, planned, measured }) {
  if (avg_min == null || measured < MIN_MEASURED) return null
  const diff = avg_min - planned
  if (Math.abs(diff) < Math.max(3, planned * 0.15)) return null
  return `dauert im Schnitt ${avg_min} statt ${planned} Min.`
}

export const customersLabel = count => (count === 1 ? '1 Kunde' : `${count} Kunden`)
