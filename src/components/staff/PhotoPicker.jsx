import { useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import { Avatar } from '../ui/Avatar.jsx'
import { Spinner } from '../ui/Spinner.jsx'
import { squareJpeg } from '../../utils/imageResize.js'

/** onSave(blob | null) uploads or removes the photo right away */
export function PhotoPicker({ member, onSave }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function run(getBlob) {
    setBusy(true)
    setError(null)
    try {
      let blob
      try { blob = await getBlob() } catch { throw new Error('Dieses Foto lässt sich nicht öffnen. Bitte JPG oder PNG nehmen.') }
      await onSave(blob)
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar name={member.name} color={member.color} path={member.avatar_path} size="lg" />
      <div className="min-w-0">
        <input ref={input} type="file" accept="image/*" className="hidden" aria-label="Foto auswählen"
          onChange={e => { const [file] = e.target.files; e.target.value = ''; if (file) run(() => squareJpeg(file)) }} />
        <button type="button" disabled={busy} onClick={() => input.current.click()} className="row-action -ml-2.5">
          {busy ? <Spinner size="sm" /> : <Camera size={20} aria-hidden="true" />}{member.avatar_path ? 'Foto ändern' : 'Foto hinzufügen'}
        </button>
        {member.avatar_path && !busy && (
          <button type="button" onClick={() => run(async () => null)} className="row-action -ml-2.5 text-red-700">Entfernen</button>
        )}
        <p className="text-xs text-gray-500">Kunden sehen das Foto bei der Auswahl.</p>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      </div>
    </div>
  )
}
