import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { PLAN_LABELS, licenseState } from '../../utils/license.js'
import { Badge } from '../ui/Badge.jsx'
import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'
import { Spinner } from '../ui/Spinner.jsx'

function LicenseForm({ salon, onSave }) {
  const [form, setForm] = useState({
    planType: salon.plan_type, licensedUntil: salon.licensed_until ?? '', isBlocked: salon.is_blocked, note: salon.note ?? '',
  })
  const [state, setState] = useState('idle') // 'idle' | 'busy' | 'saved' | 'failed'
  const set = changes => { setForm(f => ({ ...f, ...changes })); setState('idle') }

  async function handleSubmit(e) {
    e.preventDefault()
    setState('busy')
    try { await onSave(form); setState('saved') } catch { setState('failed') }
  }

  const id = name => `${name}-${salon.id}`
  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-4 border-t border-gray-200 pt-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor={id('plan')}>Paket</label>
          <select id={id('plan')} className="field" value={form.planType} onChange={e => set({ planType: e.target.value })}>
            {Object.entries(PLAN_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor={id('until')}>Gültig bis (leer = unbegrenzt)</label>
          <input id={id('until')} type="date" className="field" value={form.licensedUntil} onChange={e => set({ licensedUntil: e.target.value })} />
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor={id('note')}>Notiz, sieht nur der Admin</label>
        <textarea id={id('note')} rows={2} className="field resize-none" value={form.note} onChange={e => set({ note: e.target.value })} />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" className="h-6 w-6 accent-brand-500" checked={form.isBlocked} onChange={e => set({ isBlocked: e.target.checked })} />
        <span>Salon sperren: keine neuen Kunden</span>
      </label>
      {state === 'failed' && <p className="text-sm text-red-700" role="alert">Das konnte nicht gespeichert werden.</p>}
      <Button type="submit" className="w-full" disabled={state === 'busy'}>
        {state === 'busy' ? <Spinner size="sm" /> : state === 'saved' ? 'Gespeichert' : 'Lizenz speichern'}
      </Button>
    </form>
  )
}

/** A new salon, or one that changed its name after the approval */
function ApprovalRow({ salon, isNew, onApprove }) {
  const [state, setState] = useState('idle') // 'idle' | 'busy' | 'failed'
  async function handleClick() {
    setState('busy')
    try { await onApprove(); setState('idle') } catch { setState('failed') }
  }
  return (
    <div className="mt-3 space-y-3 border-t border-gray-200 pt-3">
      <p className="text-sm text-gray-600">
        {isNew
          ? `Angemeldet am ${new Date(salon.created_at).toLocaleDateString('de-DE')}. Kunden finden den Salon erst nach der Freigabe.`
          : `Hieß bei der Freigabe „${salon.approved_name}“.`}
      </p>
      {state === 'failed' && <p className="text-sm text-red-700" role="alert">Das konnte nicht gespeichert werden.</p>}
      <Button className="w-full" onClick={handleClick} disabled={state === 'busy'}>
        {state === 'busy' ? <Spinner size="sm" /> : isNew ? 'Salon freigeben' : 'Neuen Namen bestätigen'}
      </Button>
    </div>
  )
}

export function SalonLicenseCard({ salon, onSave, onApprove }) {
  const [open, setOpen] = useState(false)
  const license = licenseState(salon)
  const isNew = !salon.approved_at
  const renamed = !isNew && salon.approved_name !== salon.name
  return (
    <Card>
      <button className="flex w-full items-center gap-3 text-left" aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold leading-snug">{salon.name}</span>
          <span className="block break-words text-sm text-gray-500">{[salon.email, salon.address].filter(Boolean).join(' · ')}</span>
          <span className="mt-1 block text-sm text-gray-600">{salon.staff_count} Mitarbeiter, {salon.customers_30d} Kunden in 30 Tagen</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <Badge color="blue">{PLAN_LABELS[salon.plan_type]}</Badge>
          <Badge color={license.ok ? 'green' : license.pending ? 'yellow' : 'red'}>{license.pending ? 'Neu' : license.label}</Badge>
        </span>
        <ChevronDown size={22} className={`shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {(isNew || renamed) && <ApprovalRow salon={salon} isNew={isNew} onApprove={onApprove} />}
      {open && <LicenseForm salon={salon} onSave={onSave} />}
    </Card>
  )
}
