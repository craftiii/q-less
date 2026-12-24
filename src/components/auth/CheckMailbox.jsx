import { Link } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { Card } from '../ui/Card.jsx'

/** Reads the same whether the address has an account or not */
export function CheckMailbox({ title, children }) {
  return (
    <Card className="space-y-3 p-5 text-center text-gray-900">
      <Mail size={36} className="mx-auto text-brand-500" aria-hidden="true" />
      <p className="font-semibold">{title}</p>
      <p className="text-sm text-gray-600">{children}</p>
      <Link to="/login" className="inline-flex min-h-11 items-center font-semibold text-brand-700 underline underline-offset-4">Zum Login</Link>
    </Card>
  )
}
