import { useNavigate } from 'react-router-dom'
import { AppShell } from '../layout/AppShell.jsx'
import { Header } from '../layout/Header.jsx'

export function LegalPage({ title, children }) {
  const navigate = useNavigate()
  // Opened directly there is no page to go back to
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))
  return (
    <AppShell>
      <Header title={title} onBack={back} />
      <div className="space-y-7 px-4 py-6 leading-relaxed break-words">{children}</div>
    </AppShell>
  )
}

export function LegalSection({ title, children }) {
  return <section className="space-y-2"><h2 className="text-lg font-bold">{title}</h2>{children}</section>
}

export function ExternalLink({ href, children }) {
  return <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-brand-500 underline underline-offset-4">{children}</a>
}
