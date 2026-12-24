// Invisible check against robots (Cloudflare Turnstile). Without a site key it is off.
// Supabase must have the matching secret, otherwise it rejects or ignores the token.
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
export const captchaAvailable = Boolean(SITE_KEY)
let loading

function loadScript() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.onload = resolve
    script.onerror = () => { loading = undefined; script.remove(); reject(new Error('captcha')) }
    document.head.append(script)
  })
  return loading
}

/** One token per login attempt, undefined if the check is off or fails (then the server decides) */
export async function getCaptchaToken() {
  if (!SITE_KEY) return undefined
  const box = document.createElement('div')
  box.className = 'fixed inset-x-0 bottom-4 z-50 flex justify-center'
  try {
    await loadScript()
    document.body.append(box)
    return await new Promise((resolve, reject) => {
      window.turnstile.render(box, {
        sitekey: SITE_KEY, appearance: 'interaction-only', callback: resolve,
        'error-callback': () => { reject(new Error('captcha')); return true },
      })
    })
  } catch {
    return undefined
  } finally {
    box.remove()
  }
}
