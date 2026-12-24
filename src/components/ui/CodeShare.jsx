import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { formatInviteCode, inviteLink } from '../../utils/inviteCode.js'

/** Hands the link on: share sheet on the phone, clipboard everywhere else */
export function CodeShare({ code, className = '' }) {
  const [state, setState] = useState('idle') // 'idle' | 'copied' | 'failed'

  async function handleShare() {
    const url = inviteLink(code)
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: 'Q-Less', text: `Dein Einladungscode für Q-Less: ${formatInviteCode(code)}`, url }); return } catch (e) { if (e.name === 'AbortError') return }
    }
    try { await navigator.clipboard.writeText(url); setState('copied') } catch { setState('failed') }
  }

  return (
    <button type="button" onClick={handleShare} className={`row-action ${className}`}>
      <Share2 size={18} aria-hidden="true" />
      <span role="status">{{ idle: 'Teilen', copied: 'Link kopiert', failed: 'Bitte abtippen' }[state]}</span>
    </button>
  )
}
