import { useState } from 'react'
import { Coins } from 'lucide-react'
import { useMyInvite } from '../../hooks/useInvites.js'
import { formatInviteCode } from '../../utils/inviteCode.js'
import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'
import { CodeShare } from '../ui/CodeShare.jsx'

/** Only for people the admin allowed to invite */
export function InviteFriends() {
  const { invite, renew } = useMyInvite()
  const [error, setError] = useState(null)
  if (!invite || (invite.max_uses === 0 && invite.coins === 0)) return null
  const left = Math.max(0, invite.max_uses - invite.uses)

  async function handleRenew() {
    if (invite.code && !confirm('Neuen Code erzeugen? Der alte gilt dann nicht mehr.')) return
    setError(null)
    try { await renew() } catch (e) { setError(e.message) }
  }

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">Freunde einladen</h2>
      <Card className="space-y-3">
        <p className="flex items-center gap-2 font-semibold"><Coins size={22} className="text-brand-500" aria-hidden="true" />{invite.coins} Coins</p>
        {left > 0 && invite.code && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-gray-50 px-4 py-2">
            <p className="font-mono text-2xl font-bold tracking-wider">{formatInviteCode(invite.code)}</p>
            <CodeShare code={invite.code} className="-mr-2" />
          </div>
        )}
        <p className="text-sm text-gray-600">
          {left > 0 ? `Noch ${left} von ${invite.max_uses} Einladungen frei. Für jeden, der ein Konto anlegt, bekommst du 10 Coins.` : 'Gerade hast du keine Einladungen frei.'}
        </p>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        {left > 0 && <Button variant={invite.code ? 'secondary' : 'primary'} className="w-full" onClick={handleRenew}>{invite.code ? 'Neuen Code erzeugen' : 'Einladungscode erzeugen'}</Button>}
      </Card>
    </section>
  )
}
