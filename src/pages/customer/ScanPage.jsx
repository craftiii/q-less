import { Link, useNavigate } from 'react-router-dom'
import { CameraOff } from 'lucide-react'
import { useQrScanner } from '../../hooks/useQrScanner.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

const PROBLEMS = {
  denied: 'Die Kamera ist für diese Seite gesperrt. Du kannst sie in den Einstellungen des Browsers freigeben.',
  failed: 'Wir kommen gerade nicht an die Kamera. Du kannst den Code auch mit der normalen Kamera-App scannen.',
}

export default function ScanPage() {
  const navigate = useNavigate()
  const { video, state, foreignCode } = useQrScanner(token => navigate(`/check-in/${token}`, { replace: true }))
  const problem = PROBLEMS[state]

  return (
    <AppShell>
      <Header title="QR-Code scannen" onBack={() => navigate('/me')} />
      <div className="flex-1 space-y-4 px-4 py-5">
        {problem ? (
          <div className="space-y-3 py-8 text-center">
            <CameraOff size={40} className="mx-auto text-brand-500" aria-hidden="true" />
            <p role="alert">{problem}</p>
          </div>
        ) : (
          <>
            <div className="relative aspect-square overflow-hidden rounded-3xl bg-brand-900">
              <video ref={video} className="h-full w-full object-cover" muted playsInline aria-label="Bild der Kamera" />
              {state === 'starting'
                ? <div className="absolute inset-0 flex items-center justify-center text-white"><Spinner /></div>
                : <div className="absolute inset-[15%] rounded-3xl border-4 border-ticket-400" aria-hidden="true" />}
            </div>
            <p className="text-center" role="status">
              {foreignCode ? 'Das ist kein Code von Q-Less. Such den QR-Code am Eingang des Ladens.' : 'Halte die Kamera auf den QR-Code am Laden.'}
            </p>
          </>
        )}
        <Link to="/salons" className="flex min-h-14 items-center justify-center rounded-xl border border-gray-300 bg-white font-semibold">Lieber Laden auswählen</Link>
      </div>
    </AppShell>
  )
}
