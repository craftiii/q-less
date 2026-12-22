const colors = {
  blue:   'bg-brand-100 text-brand-700',
  green:  'bg-green-100 text-green-800',
  yellow: 'bg-ticket-200 text-brand-900',
  red:    'bg-red-100 text-red-700',
  gray:   'bg-gray-100 text-gray-600',
}

export function Badge({ children, color = 'gray', className = '' }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${colors[color]} ${className}`}>
      {children}
    </span>
  )
}
