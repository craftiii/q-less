import { licenseState } from '../../utils/license.js'

export function LicenseNotice({ provider }) {
  const state = provider && licenseState(provider)
  if (!state || state.ok) return null
  if (state.pending) return (
    <p role="status" className="mx-4 mt-4 rounded-2xl bg-ticket-400 px-4 py-3 text-brand-900">
      <strong>Dein Salon wartet auf die Freigabe durch Q-Less.</strong> Richte schon alles ein. Kunden finden dich und können sich einreihen, sobald er freigegeben ist.
    </p>
  )
  return (
    <p role="alert" className="mx-4 mt-4 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-red-800">
      <strong>Lizenz: {state.label}.</strong> Neue Kunden können sich nicht einreihen. Wer schon wartet, kann noch bedient werden. Bitte melde dich bei Q-Less.
    </p>
  )
}
