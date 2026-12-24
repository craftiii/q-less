import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, ChevronDown, ChevronRight, ChevronUp, Plus } from 'lucide-react'
import { useProviderStore } from '../../store/providerStore.js'
import { getAllServices, createService, updateService } from '../../services/catalogService.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { Badge } from '../../components/ui/Badge.jsx'

function ServiceForm({ initial, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [duration, setDuration] = useState(initial?.duration_min ?? '')
  const [buffer, setBuffer] = useState(initial?.buffer_min ?? 0)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    await onSave({ name, durationMin: Number(duration), bufferMin: Number(buffer) })
    setSaving(false)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-2">
      <input
        className="field"
        placeholder="Name, z.B. Haarschnitt" value={name} maxLength={80}
        onChange={e => setName(e.target.value)} required
      />
      <div className="flex gap-2">
        <div className="flex-1">
          <label className="field-label">Dauer (Min.)</label>
          <input type="number" min="1" max="600"
            className="field"
            value={duration} onChange={e => setDuration(e.target.value)} required
          />
        </div>
        <div className="flex-1">
          <label className="field-label">Pause danach (Min.)</label>
          <input type="number" min="0" max="240"
            className="field"
            value={buffer} onChange={e => setBuffer(e.target.value)}
          />
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={saving}>
          {saving ? <Spinner size="sm" /> : 'Speichern'}
        </Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>
          Abbrechen
        </Button>
      </div>
    </form>
  )
}

function ServiceRow({ service, index, total, onEdit, onToggle, onMove }) {
  return (
    <Card className="pb-1.5">
      <div className="flex items-center gap-2">
        <div className={`flex-1 min-w-0 ${service.is_active ? '' : 'opacity-60'}`}>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-lg font-semibold leading-snug">{service.name}</span>
            {!service.is_active && <Badge color="gray">Inaktiv</Badge>}
          </div>
          <p className="text-sm text-gray-500">
            {service.duration_min} Min.{service.buffer_min > 0 ? ` + ${service.buffer_min} Min. Pause` : ''}
          </p>
        </div>
        <button onClick={() => onMove(index, -1)} disabled={index === 0} className="row-action" aria-label="Nach oben"><ChevronUp size={22} /></button>
        <button onClick={() => onMove(index, 1)} disabled={index === total - 1} className="row-action -ml-2 -mr-2" aria-label="Nach unten"><ChevronDown size={22} /></button>
      </div>
      <div className="mt-2 -mx-2.5 flex border-t border-gray-100 pt-1">
        <button onClick={() => onEdit(service)} className="row-action">Bearbeiten</button>
        <button onClick={() => onToggle(service)} className="row-action">{service.is_active ? 'Pausieren' : 'Aktivieren'}</button>
      </div>
    </Card>
  )
}

export default function CatalogPage() {
  const { provider } = useProviderStore()
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [editing, setEditing] = useState(null)

  useEffect(() => {
    if (!provider) return
    // Load all services including inactive
    loadServices()
  }, [provider])

  async function loadServices() {
    try {
      const data = await getAllServices(provider.id)
      setServices(data)
    } catch { /* silent */ }
    setLoading(false)
  }

  async function handleAdd({ name, durationMin, bufferMin }) {
    const s = await createService({ providerId: provider.id, name, durationMin, bufferMin })
    setServices(prev => [...prev, s])
    setShowAdd(false)
  }

  async function handleEdit({ name, durationMin, bufferMin }) {
    const s = await updateService(editing.id, { name, duration_min: durationMin, buffer_min: bufferMin })
    setServices(prev => prev.map(x => x.id === s.id ? s : x))
    setEditing(null)
  }

  async function handleToggle(service) {
    const s = await updateService(service.id, { is_active: !service.is_active })
    setServices(prev => prev.map(x => x.id === s.id ? s : x))
  }

  async function handleMove(index, dir) {
    const next = [...services]
    const target = index + dir
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setServices(next)
    // Persist order via updated_at trick — simple approach for MVP
    await Promise.all([
      updateService(next[index].id, { buffer_min: next[index].buffer_min }),
      updateService(next[target].id, { buffer_min: next[target].buffer_min }),
    ])
  }

  return (
    <AppShell>
      <Header
        title="Leistungen"
        action={
          <Button variant="onDark" className="!min-h-11 px-4 text-sm" onClick={() => { setShowAdd(v => !v); setEditing(null) }}>
            {showAdd ? 'Abbrechen' : <><Plus size={18} aria-hidden="true" />Neu</>}
          </Button>
        }
      />
      <div className="flex-1 p-4 space-y-3">
        {showAdd && (
          <Card className="border-brand-200 bg-brand-50">
            <p className="text-lg font-bold">Neue Leistung</p>
            <ServiceForm onSave={handleAdd} onCancel={() => setShowAdd(false)} />
          </Card>
        )}

        {services.length > 0 && !showAdd && (
          <Link to="/provider/library" className="flex min-h-12 items-center gap-3 rounded-2xl bg-brand-100 px-4 font-semibold text-brand-700">
            <BookOpen size={20} aria-hidden="true" />Aus Bibliothek wählen
            <ChevronRight size={20} className="ml-auto" aria-hidden="true" />
          </Link>
        )}

        {loading && <div className="flex justify-center py-8"><Spinner /></div>}

        {services.map((s, i) => (
          editing?.id === s.id ? (
            <Card key={s.id} className="border-brand-200">
              <p className="text-lg font-bold">Bearbeiten</p>
              <ServiceForm initial={s} onSave={handleEdit} onCancel={() => setEditing(null)} />
            </Card>
          ) : (
            <ServiceRow
              key={s.id}
              service={s}
              index={i}
              total={services.length}
              onEdit={setEditing}
              onToggle={handleToggle}
              onMove={handleMove}
            />
          )
        ))}

        {!loading && services.length === 0 && !showAdd && (
          <div className="text-center py-16 space-y-3">
            <p className="text-lg text-gray-500">Noch keine Leistungen.</p>
            <Button onClick={() => setShowAdd(true)}>Manuell anlegen</Button>
            <div>
              <Link to="/provider/library">
                <Button variant="secondary">Aus Bibliothek wählen</Button>
              </Link>
            </div>
          </div>
        )}
      </div>
      <BottomNav />
    </AppShell>
  )
}
