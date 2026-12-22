import { useState } from 'react'
import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'
import { Spinner } from '../ui/Spinner.jsx'

const fieldClass = 'w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

/** staff = [] hides the staff field (staff member books for themselves, or salon without staff) */
export function AppointmentForm({ services, staff, onSubmit, onClose }) {
  const [form, setForm] = useState({ customerName: '', serviceId: '', staffId: '', time: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await onSubmit(form)
      onClose()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} className="space-y-3">
        <label className="block text-sm font-medium text-gray-700">
          Name
          <input className={`${fieldClass} mt-1`} value={form.customerName} onChange={set('customerName')}
            placeholder="Vorname reicht" maxLength={60} required />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Leistung
          <select className={`${fieldClass} mt-1`} value={form.serviceId} onChange={set('serviceId')} required>
            <option value="">Bitte wählen</option>
            {services.map(s => <option key={s.id} value={s.id}>{s.name} ({s.duration_min} Min.)</option>)}
          </select>
        </label>
        {staff.length > 0 && (
          <label className="block text-sm font-medium text-gray-700">
            Mitarbeiter
            <select className={`${fieldClass} mt-1`} value={form.staffId} onChange={set('staffId')} required>
              <option value="">Bitte wählen</option>
              {staff.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
        <label className="block text-sm font-medium text-gray-700">
          Uhrzeit
          <input type="time" className={`${fieldClass} mt-1`} value={form.time} onChange={set('time')} required />
        </label>
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Abbrechen</Button>
          <Button type="submit" className="flex-1" disabled={saving}>
            {saving ? <Spinner size="sm" /> : 'Termin speichern'}
          </Button>
        </div>
      </form>
    </Card>
  )
}
