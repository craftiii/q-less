import { Check } from 'lucide-react'

/** One option in a list of big tappable choices */
export function SelectRow({ selected, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`w-full min-h-[4.5rem] flex items-center gap-3 rounded-2xl border-2 bg-white px-4 py-3 text-left transition-colors ${
        selected ? 'border-brand-500' : 'border-gray-200 hover:border-gray-300'
      }`}
    >
      {children}
      <span className={`ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
        selected ? 'bg-brand-500 text-white' : 'border-2 border-gray-300'
      }`}>
        {selected && <Check size={18} strokeWidth={3} aria-hidden="true" />}
      </span>
    </button>
  )
}
