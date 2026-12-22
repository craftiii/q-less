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
