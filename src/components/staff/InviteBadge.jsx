import { Badge } from '../ui/Badge.jsx'

export function InviteBadge({ member }) {
  if (member.invite_status === 'accepted') return member.must_change_password
    ? <Badge color="yellow">Startpasswort</Badge>
    : <Badge color="green">Login aktiv</Badge>
  if (!member.email) return <Badge color="gray">Kein Login</Badge>
  return <Badge color="yellow">Einladung ausstehend</Badge>
}
