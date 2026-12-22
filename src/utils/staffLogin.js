import { STAFF_LOGIN_DOMAIN } from '../config/constants.js'

/** Login field accepts a username or an e-mail address; Supabase Auth always needs an e-mail */
export function loginToEmail(login) {
  const value = login.trim().toLowerCase()
  return value.includes('@') ? value : `${value}@${STAFF_LOGIN_DOMAIN}`
}

function slug(text) {
  return text.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[^a-z0-9]/g, '')
}

const GENERIC = /salon|studio|friseur|barber|haar|hair/

/** "Max Müller" + "Salon Schnittpunkt" → "max.schnittpunkt" */
export function suggestUsername(staffName, providerName) {
  const words = providerName.split(/\s+/).map(slug).filter(Boolean)
  const distinct = words.filter(w => !GENERIC.test(w))
  const salon = [...(distinct.length ? distinct : words)].sort((a, b) => b.length - a.length)[0]
  return [slug(staffName.trim().split(/\s+/)[0] ?? ''), salon].filter(Boolean).join('.').slice(0, 40)
}

/** Readable start password — no characters that look alike (0/O, 1/l) */
export function generateStartPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  const values = crypto.getRandomValues(new Uint32Array(10))
  return Array.from(values, v => chars[v % chars.length]).join('')
}
