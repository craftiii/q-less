const KEY = 'qless_last_login'

/** How someone last signed in on this device: 'google' | 'email' | null */
export function getLastLogin() {
  try { return localStorage.getItem(KEY) } catch { return null }
}

export function rememberLogin(method) {
  try { localStorage.setItem(KEY, method) } catch { /* private mode: no badge */ }
}
