import { useEffect, useRef, useState } from 'react'
import { createQrReader, openCamera } from '../services/qrScanService.js'
import { qrTokenFromText } from '../utils/qrCodeHelper.js'
import { QR_SCAN_INTERVAL } from '../config/constants.js'

/** Reads the camera until a Q-Less code shows up. state: 'starting' | 'on' | 'denied' | 'failed' */
export function useQrScanner(onToken) {
  const video = useRef(null)
  const callback = useRef(onToken)
  callback.current = onToken
  const [state, setState] = useState('starting')
  const [foreignCode, setForeignCode] = useState(false)

  useEffect(() => {
    let stopped = false, stream = null, timer = null
    const stop = () => { stopped = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()) }

    async function start() {
      try {
        const [camera, read] = await Promise.all([openCamera().then(s => (stream = s)), createQrReader()])
        if (stopped) { camera.getTracks().forEach(t => t.stop()); return }
        video.current.srcObject = camera
        await video.current.play()
        setState('on')
        timer = setInterval(() => {
          const text = read(video.current)
          if (!text) return
          const token = qrTokenFromText(text)
          if (!token) { setForeignCode(true); return }
          stop()
          callback.current(token)
        }, QR_SCAN_INTERVAL)
      } catch (e) {
        if (stopped) return
        stop()
        setState(e.name === 'NotAllowedError' ? 'denied' : 'failed')
      }
    }
    start()
    return stop
  }, [])

  return { video, state, foreignCode }
}
