const variants = {
  primary: 'bg-brand-500 hover:bg-brand-600 text-white',
  secondary: 'bg-white hover:bg-gray-50 text-gray-800 border border-gray-300',
  danger: 'bg-white hover:bg-red-50 text-red-700 border border-red-300',
  ghost: 'hover:bg-gray-100 text-gray-600',
  onDark: 'bg-white/15 hover:bg-white/25 text-white',
}

export function Button({ children, variant = 'primary', className = '', disabled, ...props }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 min-h-12 rounded-xl px-5 py-2.5 text-base font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  )
}
