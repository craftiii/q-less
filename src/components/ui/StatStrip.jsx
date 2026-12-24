/** Key figures on the dark band below the header */
export function StatStrip({ items }) {
  return (
    <dl className="bleed flex bg-brand-700 px-4 pt-1 pb-4 text-white" style={{ '--bleed': '#083c3f' }}>
      {items.map(({ label, value }) => (
        <div key={label} className="flex flex-1 flex-col-reverse min-w-0">
          <dt className="text-xs text-brand-100">{label}</dt>
          <dd className="text-xl sm:text-2xl font-extrabold leading-tight tabular-nums whitespace-nowrap">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
