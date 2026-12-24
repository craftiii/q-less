const LABELS = { admin: 'Chef', staff: 'Angestellter', platform: 'Admin' }

/** Who is logged in, and where this person may go. Only for logins with a job in Q-Less, not for customers */
export function accountMenu({ user, role, staffProfile, isPlatformAdmin, support }) {
  if (!user || !LABELS[role]) return null
  // Own places only: while helping a salon, the way back is the strip on top
  const links = support ? [] : [
    isPlatformAdmin && ['/admin', 'Adminportal'],
    role === 'admin' && ['/provider', 'Laden'],
    staffProfile && ['/staff', 'Meine Kunden'],
    ['/me', 'Mein Kundenprofil'],
    role === 'admin' && ['/account', 'E-Mail und Passwort'],
  ].filter(Boolean)
  const isStaff = role === 'staff'
  return {
    title: isStaff ? staffProfile.name : user.email,
    label: isPlatformAdmin ? (role === 'admin' && !support ? 'Admin und Chef' : 'Admin') : LABELS[role],
    links,
  }
}

/** First page after the login */
export function homePath({ role, isPlatformAdmin, support }) {
  if (isPlatformAdmin && !support) return '/admin'
  return { admin: '/provider', staff: '/staff', platform: '/admin', customer: '/me' }[role] ?? '/onboarding'
}
