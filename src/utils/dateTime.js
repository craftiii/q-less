export const formatTime = iso =>
  new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })

/** Local calendar day as 'YYYY-MM-DD' */
export function toDay(date = new Date()) {
  const pad = n => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function addDays(day, count) {
  const date = new Date(`${day}T12:00`)
  date.setDate(date.getDate() + count)
  return toDay(date)
}

export function formatDay(day) {
  if (day === toDay()) return 'Heute'
  if (day === addDays(toDay(), 1)) return 'Morgen'
  return new Date(`${day}T12:00`).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' })
}

export const formatDateTime = iso =>
  new Date(iso).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Months are 'YYYY-MM'

export const formatMonth = month =>
  new Date(`${month}-01T12:00`).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })

export function shiftMonth(month, count) {
  const [year, number] = month.split('-').map(Number)
  return toDay(new Date(year, number - 1 + count, 1)).slice(0, 7)
}

/** Days of the month for a grid that starts on Monday, null for the cells before the first */
export function monthDays(month) {
  const [year, number] = month.split('-').map(Number)
  const before = (new Date(year, number - 1, 1).getDay() + 6) % 7
  const length = new Date(year, number, 0).getDate()
  return [...Array(before).fill(null), ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
}

export const formatDate = iso =>
  new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })
