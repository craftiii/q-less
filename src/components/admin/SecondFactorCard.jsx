import { ShieldCheck } from 'lucide-react'
import { useSecondFactor } from '../../hooks/useSecondFactor.js'
import { CodeForm } from '../auth/CodeForm.jsx'
import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'

export function SecondFactorCard() {
  const { state, setup, error, start, confirm: confirmCode, cancel, remove } = useSecondFactor()
  if (state === 'loading' || state === 'failed') return null

  function handleRemove() {
    if (confirm('Zweiten Faktor wirklich entfernen? Dann reicht wieder dein Passwort allein.')) remove()
  }

  return (
    <Card className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck size={22} className="text-brand-500" aria-hidden="true" />Zweiter Faktor</h2>
      {state === 'off' && <>
        <p className="text-sm text-gray-600">Noch nicht eingerichtet. Danach braucht dein Login zusätzlich einen Code von deinem Handy, ein gestohlenes Passwort reicht nicht mehr.</p>
        <Button className="w-full" onClick={start}>Einrichten</Button>
      </>}
      {state === 'setup' && <>
        <p className="text-sm text-gray-600">Scanne den Code mit einer Authenticator-App, zum Beispiel Google Authenticator. Tippe dann ein, was sie anzeigt.</p>
        <img src={setup.qr} alt="QR-Code für die Authenticator-App" className="mx-auto w-48 bg-white" />
        <p className="text-center text-sm text-gray-600">Am selben Handy? Diesen Schlüssel in der App eingeben:<br /><span className="break-all font-mono text-gray-900">{setup.secret}</span></p>
        <CodeForm label="Aktivieren" onSubmit={confirmCode} />
        <Button variant="secondary" className="w-full" onClick={cancel}>Abbrechen</Button>
      </>}
      {state === 'on' && <>
        <p className="text-sm text-gray-600">Aktiv. Beim Login fragt Q-Less nach dem Code aus deiner App.</p>
        <Button variant="secondary" className="w-full" onClick={handleRemove}>Entfernen</Button>
      </>}
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    </Card>
  )
}
