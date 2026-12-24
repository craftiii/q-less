/** Key figures in two columns. tiles: { label, value, note } */
export function StatTiles({ tiles }) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:auto-cols-fr md:grid-flow-col md:grid-cols-none">
      {tiles.map(({ label, value, note }) => (
        <div key={label} className="flex flex-col rounded-2xl border border-gray-200 bg-white p-4 last:odd:col-span-2 md:last:odd:col-span-1">
          <dt className="text-sm text-gray-600">{label}</dt>
          <dd className="text-3xl font-extrabold leading-tight">{value}</dd>
          {note && <dd className="mt-1 text-xs text-gray-500">{note}</dd>}
        </div>
      ))}
    </dl>
  )
}
