const COLORS = [
  ['#1d6fd1', 'Blau'], ['#10b981', 'Grün'], ['#f59e0b', 'Gelb'], ['#ef4444', 'Rot'],
  ['#8b5cf6', 'Lila'], ['#ec4899', 'Pink'], ['#14b8a6', 'Türkis'], ['#f97316', 'Orange'],
]
export const DEFAULT_COLOR = COLORS[0][0]

export function ColorPicker({ value, onChange }) {
  return (
    <div>
      <p className="field-label">Farbe</p>
      <div className="flex gap-2 flex-wrap">
        {COLORS.map(([color, name]) => (
          <button key={color} type="button" onClick={() => onChange(color)} aria-label={name} aria-pressed={value === color}
            className={`w-11 h-11 rounded-full border-4 transition-all ${value === color ? 'border-gray-800' : 'border-white'}`}
            style={{ background: color }} />
        ))}
      </div>
    </div>
  )
}
