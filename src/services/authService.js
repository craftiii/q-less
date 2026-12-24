import { createClient } from '@supabase/supabase-js'
import { supabase, supabaseUrl, supabaseAnonKey } from './supabase.js'
import { getCaptchaToken } from './captchaService.js'
import { emptyFolder } from './imageStore.js'

const TRY_AGAIN = 'Das hat nicht geklappt. Bitte noch einmal versuchen.'
const OFFLINE = 'Der Login geht gerade nicht. Bitte prüfe deine Internetverbindung und versuch es gleich noch einmal.'

function passwordError(error) {
  if (error.code === 'same_password') return 'Bitte ein anderes Passwort als das bisherige wählen.'
  if (error.code === 'weak_password') return 'Das Passwort ist zu schwach.'
  return null
}

/**
 * Google only counts as ready when e-mail addresses are confirmed. Without that, someone could register a
 * foreign address first and would share the account after its owner signs in with Google.
 */
export async function isGoogleReady() {
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseAnonKey }, signal: AbortSignal.timeout(2500) })
    const settings = await res.json()
    return settings.external?.google === true && settings.mailer_autoconfirm === false
  } catch {
    return false
  }
}

/** Leaves the page. Google sends the person back to `path` */
export async function signInWithGoogle(path) {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + path, queryParams: { prompt: 'select_account' } },
  })
  if (error) throw new Error(TRY_AGAIN)
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: await getCaptchaToken() } })
  if (!error) return
  if (error.code === 'invalid_credentials') throw new Error('Benutzername, E-Mail oder Passwort falsch.')
  if (error.code === 'email_not_confirmed') throw new Error('Bitte bestätige zuerst den Link in der E-Mail.')
  if (error.status === 429) throw new Error('Zu viele Versuche. Bitte warte ein paar Minuten.')
  throw new Error(OFFLINE)
}

/** Null if the address has to be confirmed first. Never tells whether an address already has an account */
export async function signUp(email, password, path) {
  const { data, error } = await supabase.auth.signUp({
    email, password, options: { emailRedirectTo: window.location.origin + path, captchaToken: await getCaptchaToken() },
  })
  if (error) {
    throw new Error(passwordError(error)
      ?? 'Das Konto konnte nicht angelegt werden. Falls du schon eins hast, logg dich ein oder setz dein Passwort zurück.')
  }
  return data.session
}

/** Same answer for known and unknown addresses */
export async function sendPasswordLink(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`, captchaToken: await getCaptchaToken(),
  })
  if (error?.status === 429) throw new Error('Gerade wurden zu viele E-Mails verschickt. Bitte versuch es später noch einmal.')
  if (error) throw new Error(TRY_AGAIN)
}

export async function setPassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(passwordError(error) ?? 'Das Passwort konnte nicht gespeichert werden.')
}

/** Second, short session just for this check: the running one keeps its confirmed second factor */
async function confirmPassword(email, password) {
  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'qless-confirm' },
  })
  const { error } = await client.auth.signInWithPassword({ email, password, options: { captchaToken: await getCaptchaToken() } })
  if (error) throw new Error(error.code === 'invalid_credentials' ? 'Das Passwort stimmt nicht.' : TRY_AGAIN)
  return client
}

export async function changePassword({ user, current, next }) {
  const client = await confirmPassword(user.email, current)
  await client.auth.signOut({ scope: 'local' })
  await setPassword(next)
}

export async function changeEmail(email) {
  const { error } = await supabase.auth.updateUser({ email })
  if (error) throw new Error('Die E-Mail-Adresse konnte nicht geändert werden.')
}

/** Signs out this device only. The tablet in the salon stays signed in */
export function signOut() {
  return supabase.auth.signOut({ scope: 'local' })
}

/** Deletes the own salon with everything in it, and the login. The DB checks password sign-in and name again */
export async function deleteMySalon({ user, salonName, password }) {
  const confirmed = await confirmPassword(user.email, password)
  // Files first: they can only be deleted as long as the salon exists
  try {
    await Promise.all(['avatars', 'banners'].map(bucket => emptyFolder(bucket, user.id)))
  } catch (e) {
    console.error(e)
    throw new Error('Die Bilder konnten nicht gelöscht werden. Bitte noch einmal versuchen.')
  }
  const { error } = await confirmed.rpc('delete_my_salon', { p_name: salonName })
  if (error) throw new Error(error.code === 'P0001' ? error.message : 'Der Salon konnte nicht gelöscht werden.')
  await confirmed.auth.signOut({ scope: 'local' })
  await signOut()
}

// Second factor -------------------------------------------------------------

/** { needsCode, method } of the running session. method: how the person signed in, 'google' | 'email' */
export async function getSignInState() {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  const methods = (data?.currentAuthenticationMethods ?? []).map(m => m.method ?? m)
  return {
    needsCode: data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2',
    method: methods.includes('oauth') ? 'google' : methods.includes('password') ? 'email' : null,
  }
}

async function factors() {
  const { data, error } = await supabase.auth.mfa.listFactors()
  if (error) throw new Error(TRY_AGAIN)
  return data
}

export const hasSecondFactor = async () => (await factors()).totp.length > 0

/** { id, qr, secret } for the authenticator app */
export async function startSecondFactor() {
  // Left over from an attempt that was not finished
  for (const f of (await factors()).all.filter(f => f.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id })
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Q-Less' })
  if (error) throw new Error(TRY_AGAIN)
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
}

/** Confirms a new factor (id), or the one of the account while signing in */
export async function confirmSecondFactor(code, id) {
  const factorId = id ?? (await factors()).totp[0]?.id
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, '') })
  if (error) throw new Error(error.status === 429 ? 'Zu viele Versuche. Bitte warte ein paar Minuten.' : 'Der Code stimmt nicht. Nimm den, der gerade in der App steht.')
}

export async function removeSecondFactor() {
  for (const f of (await factors()).totp) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id })
    if (error) throw new Error(TRY_AGAIN)
  }
}
