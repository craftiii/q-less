import { useState } from 'react'
import { createStaffCode } from '../../services/staffService.js'
import { formatDateTime } from '../../utils/dateTime.js'
import { Button } from '../ui/Button.jsx'

/** Code with which a person links the own Q-Less account to this card */
export function StaffCodeBox({ member }) {
  const [code, setCode] = useState(null) // { code, expires_at }
  const [error, setError] = useState(null)

  async function handleCreate() {
    setError(null)
    try { setCode(await createStaffCode(member.id)) } catch (e) { setError(e.message) }
  }

  if (code) return (
    <div className="rounded-xl bg-gray-50 p-4">
      <p className="text-center font-mono text-3xl font-bold tracking-widest" aria-label={`Code ${code.code.split('').join(' ')}`}>{code.code.slice(0, 4)}-{code.code.slice(4)}</p>
      <p className="mt-2 text-sm text-gray-600">Für {member.name}, gültig bis {formatDateTime(code.expires_at)}, einmal einlösbar: im eigenen Q-Less-Profil unter „Ich arbeite in einem Salon“.</p>
    </div>
  )
  return <>
    <Button className="w-full" onClick={handleCreate}>Code für eigenes Konto</Button>
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
  </>
}
