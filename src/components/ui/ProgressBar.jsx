/** percent = null: not started yet. tone: colours for dark or light ground */
export function ProgressBar({ percent, label, tone = 'light' }) {
  const dark = tone === 'dark'
  return (
    <div
      role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? 0}
      className={`h-3 w-full overflow-hidden rounded-full ${dark ? 'bg-white/20' : 'bg-gray-200'}`}
    >
      {percent != null && (
        <div
          className={`h-full rounded-full transition-[width] duration-[5000ms] ease-linear ${dark ? 'bg-ticket-400' : 'bg-brand-500'}`}
          style={{ width: `${percent}%` }}
        />
      )}
    </div>
  )
}
