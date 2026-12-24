import { Link } from 'react-router-dom'
import { Bell, QrCode, Ticket } from 'lucide-react'
import { AuthShell } from '../components/layout/AuthShell.jsx'

const STEPS = [
  [QrCode, 'QR-Code am Laden scannen', 'Ohne App und ohne Konto.'],
  [Ticket, 'Wartemarke aufs Handy', 'Du siehst deinen Platz und die Wartezeit.'],
  [Bell, 'Weggehen und rechtzeitig zurück sein', 'Q-Less sagt dir, wann du los musst.'],
]

/** First page for everybody who is not logged in */
export default function WelcomePage() {
  return (
    <AuthShell title="Warte, wo du willst" subtitle="Die Warteschlange für deinen Friseur, auf dem Handy">
      <ul className="space-y-4">
        {STEPS.map(([Icon, title, text]) => (
          <li key={title} className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-ticket-400"><Icon size={22} aria-hidden="true" /></span>
            <span>
              <span className="block font-semibold leading-snug">{title}</span>
              <span className="block text-sm text-brand-100">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="space-y-3">
        <Link to="/join" className="flex min-h-14 items-center justify-center rounded-xl bg-ticket-400 px-5 text-lg font-bold text-brand-900 hover:bg-ticket-500">Ich habe einen Einladungscode</Link>
        <Link to="/login" className="flex min-h-12 items-center justify-center rounded-xl bg-white/15 px-5 font-semibold text-white hover:bg-white/25">Einloggen</Link>
        <Link to="/scan" className="flex min-h-11 items-center justify-center text-sm font-semibold text-white underline underline-offset-4">QR-Code im Laden scannen</Link>
      </div>
    </AuthShell>
  )
}
