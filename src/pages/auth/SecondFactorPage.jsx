import { confirmSecondFactor, signOut } from '../../services/authService.js'
import { AuthShell } from '../../components/layout/AuthShell.jsx'
import { CodeForm } from '../../components/auth/CodeForm.jsx'
import { Card } from '../../components/ui/Card.jsx'

/** Stands in front of every page until the code is right. AuthLoader goes on by itself then */
export default function SecondFactorPage() {
  return (
    <AuthShell title="Noch ein Schritt" subtitle="Dein Konto ist mit einem zweiten Faktor geschützt.">
      <Card className="p-5 text-gray-900"><CodeForm label="Bestätigen" onSubmit={code => confirmSecondFactor(code)} /></Card>
      <button onClick={signOut} className="min-h-11 text-sm text-white underline underline-offset-4">Abmelden</button>
    </AuthShell>
  )
}
