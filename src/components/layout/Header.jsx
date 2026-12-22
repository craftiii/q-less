export function Header({ title, action, onBack }) {
  return (
    <header className="sticky top-0 z-10 bg-white border-b border-gray-100 px-4 py-3 flex items-center justify-between">
      <div className="flex items-center gap-2 min-w-0">
        {onBack && <button onClick={onBack} className="text-brand-500 text-lg px-1" aria-label="Zurück">←</button>}
        <h1 className="text-lg font-bold text-gray-900 truncate">{title}</h1>
      </div>
      {action && <div>{action}</div>}
    </header>
  )
}
