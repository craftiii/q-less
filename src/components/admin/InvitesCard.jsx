import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { useInvites } from '../../hooks/useInvites.js'
import { formatDate } from '../../utils/dateTime.js'
import { formatInviteCode } from '../../utils/inviteCode.js'
import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'
import { CodeShare } from '../ui/CodeShare.jsx'

/** One text and one number, used for a new code and for a new promoter */
function InviteForm({ id, textLabel, textProps, numberLabel, initial, min, button, onSubmit }) {
  const [text, setText] = useState('')
  const [count, setCount] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try { await onSubmit(text, Number(count)); setText('') } catch (err) { setError(err.message) }
    setBusy(false)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor={`${id}-text`} className="field-label">{textLabel}</label>
          <input id={`${id}-text`} className="field" value={text} onChange={e => setText(e.target.value)} {...textProps} />
        </div>
        <div className="w-24 shrink-0">
          <label htmlFor={`${id}-count`} className="field-label">{numberLabel}</label>
          <input id={`${id}-count`} type="number" min={min} max="500" className="field" value={count} onChange={e => setCount(e.target.value)} required />
        </div>
      </div>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{button}</Button>
    </form>
  )
}

function codeState({ uses, max_uses, expires_at }) {
  if (uses >= max_uses) return 'aufgebraucht'
  return new Date(expires_at) < new Date() ? 'abgelaufen' : `gültig bis ${formatDate(expires_at)}`
}

export function InvitesCard() {
  const { invites, error, create, remove, setPromoter } = useInvites()

  async function handleRemove(invite) {
    if (!confirm(`Code ${formatInviteCode(invite.code)} löschen? Wer ihn schon genutzt hat, behält sein Konto.`)) return
    try { await remove(invite.id) } catch (e) { alert(e.message) }
  }

  return (
    <Card className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Einladungscodes</h2>
        <p className="text-sm text-gray-600">Neue Konten gibt es nur mit Code. Ein Code gilt 30 Tage.</p>
        <InviteForm id="invite" textLabel="Für wen (Notiz)" textProps={{ maxLength: 80, placeholder: 'Salon in Weimar' }} numberLabel="Personen" initial={1} min="1" button="Code erzeugen" onSubmit={create} />
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        <ul className="divide-y divide-gray-200">
          {invites?.codes.map(c => (
            <li key={c.id} className="py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-lg font-bold tracking-wider">{formatInviteCode(c.code)}</span>
                <span className="flex shrink-0">
                  <CodeShare code={c.code} />
                  <button className="row-action !text-red-700" aria-label={`Code ${formatInviteCode(c.code)} löschen`} onClick={() => handleRemove(c)}><Trash2 size={18} aria-hidden="true" /></button>
                </span>
              </div>
              <p className="break-words text-sm text-gray-600">{c.note && `${c.note} · `}{c.uses} von {c.max_uses} genutzt · {codeState(c)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3 border-t border-gray-200 pt-5">
        <h2 className="text-lg font-bold">Werber</h2>
        <p className="text-sm text-gray-600">Diese Nutzer erzeugen in ihrem Profil selbst einen Code und bekommen 10 Coins je neuem Konto. Mit 0 beendest du es.</p>
        <InviteForm id="promoter" textLabel="E-Mail des Nutzers" textProps={{ type: 'email', required: true, autoComplete: 'off' }} numberLabel="Einladungen" initial={5} min="0" button="Freischalten" onSubmit={setPromoter} />
        <ul className="divide-y divide-gray-200">
          {invites?.promoters.map(p => (
            <li key={p.id} className="py-2">
              <p className="break-words font-semibold">{p.name ?? 'Ohne Profil'}</p>
              <p className="break-words text-sm text-gray-600">{p.email}</p>
              <p className="text-sm text-gray-600">{p.max_uses === 0 ? `beendet, ${p.uses} eingeladen` : `${p.uses} von ${p.max_uses} eingeladen`} · {p.coins} Coins</p>
            </li>
          ))}
        </ul>
      </section>
    </Card>
  )
}
