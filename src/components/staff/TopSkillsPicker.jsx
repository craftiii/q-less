import { MAX_TOP_SKILLS } from '../../config/constants.js'

/** Up to three services this person likes and does best */
export function TopSkillsPicker({ services, selected, onChange, hint }) {
  const chosen = selected.filter(id => services.some(s => s.id === id))
  const full = chosen.length >= MAX_TOP_SKILLS
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold">Topskills</h2>
        <span className="text-sm text-gray-500">{chosen.length} von {MAX_TOP_SKILLS}</span>
      </div>
      <p className="mb-3 text-sm text-gray-500">{hint}</p>
      <div className="flex flex-wrap gap-2">
        {services.map(s => {
          const on = chosen.includes(s.id)
          return (
            <button key={s.id} type="button" aria-pressed={on} disabled={full && !on}
              onClick={() => onChange(on ? chosen.filter(id => id !== s.id) : [...chosen, s.id])}
              className={`chip disabled:opacity-40 ${on ? 'chip-on' : 'chip-off'}`}>
              {s.name}
            </button>
          )
        })}
        {services.length === 0 && <p className="text-sm text-gray-500">Der Salon hat noch keine Leistungen angelegt.</p>}
      </div>
    </div>
  )
}
