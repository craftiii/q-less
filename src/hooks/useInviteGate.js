import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { checkInviteCode, isInvited } from '../services/inviteService.js'

/**
 * Code before the sign-up form. The code stays in the address, so it survives the way over Google and the
 * confirmation mail. The database checks it again when the profile is created.
 * open: null while checking, false = ask for a code, true = show the form
 */
export function useInviteGate(userId) {
  const [params, setParams] = useSearchParams()
  const code = params.get('code') ?? ''
  const [attempt, setAttempt] = useState(0)
  const [open, setOpen] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    async function check() {
      if (userId && await isInvited()) return true
      if (!code) return false
      if (await checkInviteCode(code)) return true
      throw new Error('Dieser Einladungscode gilt nicht oder ist schon aufgebraucht.')
    }
    setError(null)
    check().then(ok => { if (active) setOpen(ok) }).catch(e => {
      if (!active) return
      setOpen(false)
      setError(e.code ? 'Der Code konnte nicht geprüft werden. Bitte versuch es noch einmal.' : e.message)
    })
    return () => { active = false }
  }, [code, userId, attempt])

  return {
    code, open, error,
    submit: value => {
      const next = value.replace(/[^a-z0-9]/gi, '').toUpperCase()
      setParams(next ? { code: next } : {}, { replace: true })
      setAttempt(n => n + 1)
    },
  }
}
