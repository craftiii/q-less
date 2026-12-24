/** Horizontal bars with name, value and an optional note. rows: { key, lead, name, value, label, note } */
export function BarList({ rows }) {
  const max = Math.max(1, ...rows.map(r => r.value))
  return (
    <ul className="space-y-3">
      {rows.map(r => (
        <li key={r.key} className="flex items-center gap-3">
          {r.lead}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold leading-snug">{r.name}</span>
              <span className="shrink-0 font-bold tabular-nums">{r.label ?? r.value}</span>
            </div>
            <div className="mt-1 h-2.5" aria-hidden="true">
              {r.value > 0 && <div className="h-full rounded-r bg-brand-500" style={{ width: `${(r.value / max) * 100}%` }} />}
            </div>
            {r.note && <p className="mt-1 text-sm text-gray-600">{r.note}</p>}
          </div>
        </li>
      ))}
    </ul>
  )
}
