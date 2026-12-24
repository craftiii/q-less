import { Link } from 'react-router-dom'

/** Has to be reachable from every page people land on. Takes the text colour of its surroundings */
export function LegalLinks({ className = '' }) {
  return (
    <nav aria-label="Rechtliches" className={`flex justify-center gap-6 text-sm ${className}`}>
      <Link to="/impressum" className="py-3 underline underline-offset-4">Impressum</Link>
      <Link to="/datenschutz" className="py-3 underline underline-offset-4">Datenschutz</Link>
    </nav>
  )
}
