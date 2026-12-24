export const formatInviteCode = code => `${code.slice(0, 4)}-${code.slice(4)}`

/** Opens the sign-up with the code filled in */
export const inviteLink = code => `${window.location.origin}/join?code=${code}`
