import { useEffect, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { Check, CircleAlert } from 'lucide-react'
import { supabase } from '../../services/supabase.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { StateMessage } from '../../components/ui/StateMessage.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

export default function AcceptInvitePage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const staffId = params.get('staff_id')
  const [status, setStatus] = useState('linking') // linking | done | error

  useEffect(() => {
    async function link() {
      if (!staffId) { setStatus('error'); return }
      const { error } = await supabase.rpc('link_staff_account', { p_staff_id: staffId })
      if (error) { setStatus('error'); return }
      setStatus('done')
      // Full reload: the role was determined before the account was linked
      setTimeout(() => window.location.replace('/staff'), 1500)
    }
    link()
  }, [staffId])

  return (
    <AppShell tone="dark">
      {status === 'linking' && <StateMessage title="Konto wird verknüpft…"><Spinner size="lg" /></StateMessage>}
      {status === 'done' && (
        <StateMessage icon={Check} title="Willkommen im Team!">
          <p className="text-brand-100">Du wirst weitergeleitet…</p>
        </StateMessage>
      )}
      {status === 'error' && (
        <StateMessage icon={CircleAlert} title="Verknüpfung fehlgeschlagen">
          <p className="text-brand-100">Der Einladungslink ist ungültig oder abgelaufen.</p>
          <Button variant="secondary" onClick={() => navigate('/login')}>Zum Login</Button>
        </StateMessage>
      )}
    </AppShell>
  )
}
