import { avatarUrl } from '../../services/avatarService.js'
import { readableTextOn } from '../../utils/color.js'

const sizes = { sm: 'w-8 h-8 text-sm', md: 'w-11 h-11 text-base', lg: 'w-24 h-24 text-4xl' }

/** Round photo, or the initial on the staff colour */
export function Avatar({ name, color, path, size = 'md' }) {
  const background = color || '#0d5c5f'
  if (path) return <img src={avatarUrl(path)} alt="" className={`rounded-full object-cover shrink-0 ${sizes[size]}`} style={{ background }} />
  return (
    <span
      aria-hidden="true"
      className={`rounded-full flex items-center justify-center font-bold shrink-0 ${sizes[size]}`}
      style={{ background, color: readableTextOn(background) }}
    >
      {(name || '?').charAt(0).toUpperCase()}
    </span>
  )
}
