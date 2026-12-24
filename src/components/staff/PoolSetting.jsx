/** Does this person get customers from the general queue? */
export function PoolSetting({ checked, onChange, disabled, hint }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)}
        className="mt-0.5 h-6 w-6 shrink-0 rounded accent-brand-500" />
      <span>
        <span className="block font-semibold">Bekommt Kunden aus der allgemeinen Schlange</span>
        <span className="block text-sm text-gray-500">{hint}</span>
      </span>
    </label>
  )
}
