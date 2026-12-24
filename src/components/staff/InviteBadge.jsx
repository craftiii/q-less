import { Badge } from '../ui/Badge.jsx'

export function InviteBadge({ member }) {
  if (member.user_id && member.user_id === member.provider_id) return <Badge color="green">Chef-Login</Badge>
  if (member.invite_status === 'accepted') return member.must_change_password
    ? <Badge color="yellow">Startpasswort</Badge>
    : <Badge color="green">Login aktiv</Badge>
  return <Badge color="gray">Kein Login</Badge>
}
