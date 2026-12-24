import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatMonth, monthDays, shiftMonth, toDay } from '../../utils/dateTime.js'

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

/** counts = { 'YYYY-MM-DD': number of appointments } */
export function MonthCalendar({ month, onMonth, day, onDay, counts }) {
  return (
    <section aria-label="Kalender" className="rounded-2xl border border-gray-200 bg-white p-3">
      <div className="mb-1 flex items-center justify-between">
        <button className="row-action" aria-label="Monat zurück" onClick={() => onMonth(shiftMonth(month, -1))}><ChevronLeft size={24} /></button>
        <h2 className="text-lg font-bold">{formatMonth(month)}</h2>
        <button className="row-action" aria-label="Monat vor" onClick={() => onMonth(shiftMonth(month, 1))}><ChevronRight size={24} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map(w => <span key={w} className="py-1 text-xs font-medium text-gray-500">{w}</span>)}
        {monthDays(month).map((d, i) => {
          if (!d) return <span key={`empty-${i}`} />
          const count = counts[d] ?? 0
          const look = d === day ? 'bg-brand-500 text-white' : d === toDay() ? 'bg-ticket-200 text-brand-900' : 'hover:bg-gray-100'
          return (
            <button key={d} onClick={() => onDay(d)} aria-pressed={d === day}
              aria-label={`${Number(d.slice(8))}. ${formatMonth(month)}, ${count === 1 ? '1 Termin' : `${count} Termine`}`}
              className={`flex min-h-12 flex-col items-center justify-center rounded-xl leading-tight ${look}`}>
              <span className="font-semibold tabular-nums">{Number(d.slice(8))}</span>
              <span className={`text-xs font-bold tabular-nums ${d === day || d === toDay() ? '' : 'text-brand-600'}`}>{count || '\u00a0'}</span>
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-gray-500">Die kleine Zahl zeigt, wie viele Termine der Tag hat.</p>
    </section>
  )
}
