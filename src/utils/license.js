import { toDay } from './dateTime.js'

export const PLAN_LABELS = { free: 'Free', basic: 'Basic', premium: 'Premium' }

const dateLabel = day => new Date(`${day}T12:00`).toLocaleDateString('de-DE')

/** Same rule as salon_licensed() in the database. Works for a provider row and for a row of the admin portal */
export function licenseState(salon) {
  if (salon.is_blocked) return { ok: false, label: 'Gesperrt' }
  if (salon.licensed_until && salon.licensed_until < toDay()) return { ok: false, label: `Abgelaufen am ${dateLabel(salon.licensed_until)}` }
  if (!salon.approved_at) return { ok: false, pending: true, label: 'Wartet auf Freigabe' }
  return { ok: true, label: salon.licensed_until ? `Bis ${dateLabel(salon.licensed_until)}` : 'Unbegrenzt' }
}
