export function Card({ children, className = '', ...props }) {
  return (
    <div className={`bg-white rounded-2xl border border-gray-200 p-4 ${className}`} {...props}>
      {children}
    </div>
  )
}
