import { useState } from 'react'
import { Card } from '../ui/Card.jsx'

const HEIGHT = 120
const MAX_LABELED = 14 // more columns: only the highest one carries its number

/** Columns over time. columns: { key, tick, name, value }. Tap, hover or focus shows the exact value */
export function ColumnChart({ title, columns, unit }) {
  const [active, setActive] = useState(null)
  const max = Math.max(1, ...columns.map(c => c.value))
  const peak = columns.findIndex(c => c.value === max)
  const shown = columns.find(c => c.key === active)

  return (
    <Card>
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mb-2 min-h-5 text-sm text-gray-600" aria-live="polite">
        {shown ? <><strong className="text-gray-900">{unit(shown.value)}</strong> {shown.name}</> : 'Tippe auf eine Säule für Details.'}
      </p>
      <div className="flex border-b border-gray-300" onPointerLeave={() => setActive(null)}>
        {columns.map((c, i) => (
          <button
            key={c.key} type="button" aria-label={`${c.name}: ${unit(c.value)}`}
            onPointerEnter={() => setActive(c.key)} onFocus={() => setActive(c.key)} onClick={() => setActive(c.key)} onBlur={() => setActive(null)}
            className="flex min-w-0 flex-1 flex-col items-center justify-end px-px"
            style={{ height: HEIGHT + 20 }}
          >
            {c.value > 0 && (columns.length <= MAX_LABELED || i === peak) && (
              <span className="text-xs font-semibold tabular-nums text-gray-700">{c.value}</span>
            )}
            {c.value > 0 && (
              <span className={`w-full max-w-6 rounded-t ${active === c.key ? 'bg-brand-700' : 'bg-brand-500'}`}
                style={{ height: Math.max(4, (c.value / max) * HEIGHT) }} />
            )}
          </button>
        ))}
      </div>
      <div className="flex pt-1" aria-hidden="true">
        {columns.map(c => (
          <span key={c.key} className="flex min-w-0 flex-1 justify-center text-xs text-gray-500"><span className="whitespace-nowrap">{c.tick}</span></span>
        ))}
      </div>
    </Card>
  )
}
