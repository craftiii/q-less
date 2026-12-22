import { useCallback, useEffect, useRef } from 'react'
import { supabase } from '../services/supabase.js'
import { getQueueBoard } from '../services/queueService.js'
import { useQueueStore } from '../store/queueStore.js'
import { QUEUE_REFRESH_INTERVAL } from '../config/constants.js'

function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.1)
    gain.gain.setValueAtTime(0.3, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + 0.4)
  } catch {
    // Audio not available — silent fail
  }
}

const countWalkIns = entries => entries.filter(e => e.status === 'waiting' && !e.scheduled_at).length

/** Live queue of a salon. Returns reload() for an immediate refresh after own actions */
export function useQueue(providerId, onNewCustomer) {
  const { setEntries, setLoading, setError } = useQueueStore()
  const prevCountRef = useRef(null)

  const reload = useCallback(async () => {
    try {
      const data = await getQueueBoard(providerId)
      const walkIns = countWalkIns(data)
      if (prevCountRef.current !== null && walkIns > prevCountRef.current) {
        playChime()
        onNewCustomer?.()
      }
      prevCountRef.current = walkIns
      setEntries(data)
    } catch (e) {
      setError(e)
    }
  }, [providerId])

  useEffect(() => {
    if (!providerId) return

    prevCountRef.current = null
    setLoading(true)
    reload().finally(() => setLoading(false))

    const channel = supabase
      .channel(`queue:${providerId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'queue_entries', filter: `provider_id=eq.${providerId}` },
        reload,
      )
      .subscribe()
    // Wait times count down even when nobody touches the queue
    const timer = setInterval(reload, QUEUE_REFRESH_INTERVAL)

    return () => { clearInterval(timer); supabase.removeChannel(channel) }
  }, [providerId, reload])

  return reload
}
