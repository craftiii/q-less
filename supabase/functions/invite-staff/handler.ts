// Verwaltung der Mitarbeiter-Logins. Ohne Deno-Abhaengigkeiten, damit lokal testbar.
export const LOGIN_DOMAIN = 'internal.qless.cloud'
const USERNAME = /^[a-z0-9]+([._-][a-z0-9]+)*$/
const MIN_PASSWORD = 8

type Result = { status: number; body: Record<string, unknown> }
const fail = (status: number, error: string): Result => ({ status, body: { error } })
const ok = (): Result => ({ status: 200, body: { ok: true } })
const validPassword = (p: unknown) => typeof p === 'string' && p.length >= MIN_PASSWORD && p.length <= 72

// deno-lint-ignore no-explicit-any
export async function handleStaffAccount(admin: any, callerId: string, input: any): Promise<Result> {
  const { staff_id, mode } = input ?? {}

  const { data: staff, error: readError } = await admin.from('staff')
    .select('id, provider_id, user_id, username')
    .eq('id', staff_id).maybeSingle()
  if (readError) return fail(500, 'Mitarbeiter konnte nicht geladen werden.')
  // Chef des Salons, oder Support mit gueltigem Code
  const { data: allowed } = staff
    ? await admin.rpc('manages_salon', { p_user: callerId, p_provider_id: staff.provider_id })
    : { data: false }
  if (allowed !== true) return fail(403, 'Kein Zugriff auf diesen Mitarbeiter.')

  // Nur Konten, die diese Funktion selbst fuer genau diesen Mitarbeiter angelegt hat.
  // app_metadata kann der Nutzer nicht selbst aendern.
  async function ownsAccount() {
    if (!staff.user_id || !staff.username) return false
    const { data, error } = await admin.auth.admin.getUserById(staff.user_id)
    return !error && data?.user?.app_metadata?.staff_id === staff.id
      && data.user.email === `${staff.username}@${LOGIN_DOMAIN}`
  }

  if (mode === 'create') {
    const username = String(input.username ?? '').trim().toLowerCase()
    if (!USERNAME.test(username) || username.length < 3 || username.length > 40)
      return fail(400, 'Benutzername: 3 bis 40 Zeichen, nur Kleinbuchstaben, Zahlen und einzelne Punkte oder Striche.')
    if (!validPassword(input.password)) return fail(400, `Das Passwort braucht mindestens ${MIN_PASSWORD} Zeichen.`)
    if (staff.user_id) return fail(409, 'Dieser Mitarbeiter hat schon einen Login.')

    const { data, error } = await admin.auth.admin.createUser({
      email: `${username}@${LOGIN_DOMAIN}`, password: input.password, email_confirm: true,
      app_metadata: { staff_id: staff.id, role: 'staff' },
    })
    if (error) return error.code === 'email_exists'
      ? fail(409, 'Dieser Benutzername ist schon vergeben.')
      : fail(400, 'Der Login konnte nicht angelegt werden.')

    const { error: linkError } = await admin.from('staff')
      .update({ user_id: data.user.id, username, email: null, invite_status: 'accepted', must_change_password: true })
      .eq('id', staff.id)
    if (linkError) {
      await admin.auth.admin.deleteUser(data.user.id)
      return fail(500, 'Der Login konnte nicht verknüpft werden.')
    }
    return ok()
  }

  if (mode === 'reset') {
    if (!validPassword(input.password)) return fail(400, `Das Passwort braucht mindestens ${MIN_PASSWORD} Zeichen.`)
    if (!(await ownsAccount())) return fail(400, 'Dieser Mitarbeiter setzt sein Passwort selbst per E-Mail zurück.')
    // Erst die Pflicht zum Wechsel setzen: scheitert der zweite Schritt, bleibt das alte Passwort gueltig
    const { error: flagError } = await admin.from('staff').update({ must_change_password: true }).eq('id', staff.id)
    if (flagError) return fail(500, 'Das Passwort konnte nicht zurückgesetzt werden.')
    const { error } = await admin.auth.admin.updateUserById(staff.user_id, { password: input.password })
    return error ? fail(400, 'Das Passwort konnte nicht zurückgesetzt werden.') : ok()
  }

  if (mode === 'invite') {
    const email = String(input.email ?? '').trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.endsWith(`@${LOGIN_DOMAIN}`))
      return fail(400, 'Bitte eine gültige E-Mail-Adresse angeben.')
    if (staff.user_id) return fail(409, 'Dieser Mitarbeiter hat schon einen Login.')
    const { error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { staff_id: staff.id, role: 'staff' },
      redirectTo: `https://qless.cloud/staff/accept-invite?staff_id=${staff.id}`,
    })
    if (error) return error.code === 'email_exists'
      ? fail(409, 'Zu dieser E-Mail gibt es schon ein Konto.')
      : fail(400, 'Die Einladung konnte nicht verschickt werden.')
    // Erst nach erfolgreicher Einladung: diese E-Mail berechtigt zum Verknuepfen
    const { error: saveError } = await admin.from('staff')
      .update({ email, invite_status: 'pending' }).eq('id', staff.id)
    return saveError ? fail(500, 'Die Einladung konnte nicht gespeichert werden.') : ok()
  }

  if (mode === 'delete') {
    const { data: busy, error: busyError } = await admin.from('queue_entries')
      .select('id').eq('staff_id', staff.id).eq('status', 'in_service').limit(1)
    if (busyError) return fail(500, 'Der Mitarbeiter konnte nicht gelöscht werden.')
    if (busy.length) return fail(409, 'Dieser Mitarbeiter hat gerade einen Kunden. Bitte erst abschließen.')
    const removeLogin = await ownsAccount()
    const { error } = await admin.from('staff').delete().eq('id', staff.id)
    if (error) return fail(500, 'Der Mitarbeiter konnte nicht gelöscht werden.')
    if (removeLogin) await admin.auth.admin.deleteUser(staff.user_id)
    return ok()
  }

  return fail(400, 'Unbekannte Aktion.')
}
