import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from './Button.jsx'
import { addDays, formatDay } from '../../utils/dateTime.js'

/** One day with arrows, tap on the name opens the calendar. max = last day that can be chosen */
export function DayPicker({ day, onChange, max }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="ghost" aria-label="Tag zurück" onClick={() => onChange(addDays(day, -1))} className="px-3"><ChevronLeft size={26} /></Button>
      <label className="relative text-center text-xl font-bold cursor-pointer">
        {formatDay(day)}
        <input type="date" aria-label="Tag wählen" value={day} max={max} onChange={e => e.target.value && onChange(e.target.value)}
          onClick={e => e.target.showPicker?.()}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
      </label>
      <Button variant="ghost" aria-label="Tag vor" disabled={Boolean(max) && day >= max} onClick={() => onChange(addDays(day, 1))} className="px-3"><ChevronRight size={26} /></Button>
    </div>
  )
}
