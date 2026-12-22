import { readableTextOn } from '../../utils/color.js'

const sizes = { sm: 'w-8 h-8 text-sm', md: 'w-11 h-11 text-base', lg: 'w-16 h-16 text-2xl' }

export function Avatar({ name, color, size = 'md' }) {
  const background = color || '#0d5c5f'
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
