import { useState } from 'react'
import { X } from 'lucide-react'
import { createStaffLogin, inviteStaffMember, resetStaffPassword } from '../../services/staffService.js'
import { generateStartPassword, suggestUsername } from '../../utils/staffLogin.js'
import { MIN_PASSWORD_LENGTH } from '../../config/constants.js'
import { Button } from '../ui/Button.jsx'
import { Spinner } from '../ui/Spinner.jsx'

/** Sets up a login for a staff member or resets the password */
export function AccountModal({ member, providerName, onClose, onSuccess }) {
  const isReset = Boolean(member.username)
  const [mode, setMode]       = useState(isReset ? 'reset' : null) // null | 'create' | 'invite' | 'reset'
  const [email, setEmail]     = useState(member.email ?? '')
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
      if (mode === 'invite') await inviteStaffMember(member.id, email)
      else if (mode === 'reset') await resetStaffPassword(member.id, password)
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
            {mode === 'invite' ? (
              <p className="text-sm text-gray-600">Einladung an <strong>{email}</strong> verschickt.</p>
            ) : (
              <>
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
              </>
            )}
            <Button className="w-full" onClick={onClose}>Fertig</Button>
          </div>
        ) : !mode ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-500">Wie soll {member.name} sich einloggen?</p>
            <button
              onClick={() => setMode('create')}
              className="w-full text-left border border-gray-200 rounded-xl p-4 hover:border-brand-500 transition-colors"
            >
              <p className="font-medium text-sm">Benutzername + Passwort</p>
              <p className="text-xs text-gray-500 mt-0.5">Keine E-Mail nötig. Du gibst die Zugangsdaten weiter.</p>
            </button>
            <button
              onClick={() => setMode('invite')}
              className="w-full text-left border border-gray-200 rounded-xl p-4 hover:border-brand-500 transition-colors"
            >
              <p className="font-medium text-sm">Per E-Mail einladen</p>
              <p className="text-xs text-gray-500 mt-0.5">Mitarbeiter bekommt einen Link per E-Mail.</p>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {!isReset && (
              <button type="button" onClick={() => { setMode(null); setError(null) }}
                className="row-action -ml-2.5">Zurück</button>
            )}

            {mode === 'invite' ? (
              <input
                type="email" required placeholder="E-Mail-Adresse" className={input}
                value={email} onChange={e => setEmail(e.target.value)}
              />
            ) : (
              <>
                {mode === 'create' && (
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
              </>
            )}

            {error && <p className="text-sm text-red-700">{error}</p>}

            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? <Spinner size="sm" />
                : mode === 'invite' ? 'Einladung senden'
                : mode === 'reset' ? 'Passwort zurücksetzen' : 'Login anlegen'}
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
