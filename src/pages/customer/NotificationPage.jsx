import { useParams, Link } from 'react-router-dom'
import { BellRing } from 'lucide-react'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { StateMessage } from '../../components/ui/StateMessage.jsx'

export default function NotificationPage() {
  const { customerToken } = useParams()
  return (
    <AppShell tone="dark">
      <StateMessage icon={BellRing} title="Du bist gleich dran!">
        <p className="text-lg text-brand-100">Bitte mach dich jetzt auf den Weg.</p>
        <Link to={`/status/${customerToken}`}>
          <Button variant="secondary">Zurück zur Wartemarke</Button>
        </Link>
      </StateMessage>
    </AppShell>
  )
}
