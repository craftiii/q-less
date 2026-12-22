/** Full-page message: closed, done, left the queue, error */
export function StateMessage({ icon: Icon, title, children }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 text-center">
      {Icon && (
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-ticket-400 text-brand-900">
          <Icon size={36} aria-hidden="true" />
        </span>
      )}
      <h1 className="text-3xl font-extrabold leading-tight">{title}</h1>
      {children}
    </div>
  )
}
