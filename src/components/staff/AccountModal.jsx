import { useState } from 'react'
import { X } from 'lucide-react'
import { createStaffLogin, resetStaffPassword } from '../../services/staffService.js'
import { generateStartPassword, suggestUsername } from '../../utils/staffLogin.js'
import { MIN_PASSWORD_LENGTH } from '../../config/constants.js'
import { Button } from '../ui/Button.jsx'
import { Spinner } from '../ui/Spinner.jsx'

/** Sets up a login for a staff member or resets the password */
export function AccountModal({ member, providerName, onClose, onSuccess }) {
  const [isReset] = useState(Boolean(member.username)) // stays the same when the new login shows up in member
  const [username, setUsername] = useState(member.username ?? suggestUsername(member.name, providerName))
  const [password, setPassword] = useState(generateStartPassword)
  const [saving, setSaving]   = useState(false)
  const [error, setError]     = useState(null)
  const [done, setDone]       = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      if (isReset) await resetStaffPassword(member.id, password)
      else await createStaffLogin(member.id, username, password)
      setDone(true)
      onSuccess()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const input = 'field'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-900/60 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-lg font-bold">{isReset ? 'Neues Passwort' : 'Login'} für {member.name}</p>
          <button onClick={onClose} className="row-action -mr-2" aria-label="Schließen"><X size={22} /></button>
        </div>

        {done ? (
          <div className="space-y-4">
                <p className="text-sm text-gray-600">
                  Gib {member.name} diese Zugangsdaten. Das Passwort siehst du nur jetzt.
                </p>
                <dl className="rounded-xl bg-gray-50 p-4 space-y-3">
                  <div>
                    <dt className="text-xs text-gray-500">Benutzername</dt>
                    <dd className="font-mono text-lg break-all">{username}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Startpasswort</dt>
                    <dd className="font-mono text-lg break-all">{password}</dd>
                  </div>
                </dl>
                <p className="text-xs text-gray-500">Beim nächsten Login vergibt {member.name} ein eigenes Passwort.</p>
            <Button className="w-full" onClick={onClose}>Fertig</Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
                {!isReset && (
                  <div>
                    <label htmlFor="staff-username" className="field-label">Benutzername</label>
                    <input
                      id="staff-username" type="text" required minLength={3} maxLength={40} className={input}
                      autoCapitalize="none" autoCorrect="off" spellCheck={false}
                      value={username} onChange={e => setUsername(e.target.value.trim().toLowerCase())}
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="staff-password" className="field-label">Startpasswort</label>
                  <input
                    id="staff-password" type="text" required minLength={MIN_PASSWORD_LENGTH} className={input}
                    autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
                    value={password} onChange={e => setPassword(e.target.value)}
                  />
                </div>

            {error && <p className="text-sm text-red-700">{error}</p>}

            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? <Spinner size="sm" />
                : isReset ? 'Passwort zurücksetzen' : 'Login anlegen'}
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
