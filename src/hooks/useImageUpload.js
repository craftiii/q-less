import { useRef, useState } from 'react'

/** File input behind a button. toJpeg(file) prepares the picture, onSave(blob | null) uploads or removes it right away */
export function useImageUpload(toJpeg, onSave) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function run(getBlob) {
    setBusy(true)
    setError(null)
    try {
      let blob
      try { blob = await getBlob() } catch { throw new Error('Dieses Bild lässt sich nicht öffnen. Bitte JPG oder PNG nehmen.') }
      await onSave(blob)
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  return {
    busy, error,
    choose: () => input.current.click(),
    remove: () => run(async () => null),
    inputProps: {
      ref: input, type: 'file', accept: 'image/*', className: 'hidden',
      onChange: e => { const [file] = e.target.files; e.target.value = ''; if (file) run(() => toJpeg(file)) },
    },
  }
}
