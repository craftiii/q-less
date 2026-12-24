import { Camera } from 'lucide-react'
import { Avatar } from '../ui/Avatar.jsx'
import { Spinner } from '../ui/Spinner.jsx'
import { useImageUpload } from '../../hooks/useImageUpload.js'
import { squareJpeg } from '../../utils/imageResize.js'

/** onSave(blob | null) uploads or removes the photo right away */
export function PhotoPicker({ member, onSave }) {
  const { busy, error, choose, remove, inputProps } = useImageUpload(squareJpeg, onSave)
  return (
    <div className="flex items-center gap-4">
      <Avatar name={member.name} color={member.color} path={member.avatar_path} size="lg" />
      <div className="min-w-0">
        <input {...inputProps} aria-label="Foto auswählen" />
        <button type="button" disabled={busy} onClick={choose} className="row-action -ml-2.5">
          {busy ? <Spinner size="sm" /> : <Camera size={20} aria-hidden="true" />}{member.avatar_path ? 'Foto ändern' : 'Foto hinzufügen'}
        </button>
        {member.avatar_path && !busy && <button type="button" onClick={remove} className="row-action -ml-2.5 text-red-700">Entfernen</button>}
        <p className="text-xs text-gray-500">Kunden sehen das Foto bei der Auswahl.</p>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      </div>
    </div>
  )
}
