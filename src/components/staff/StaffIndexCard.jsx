import { Check } from 'lucide-react'
import { avatarUrl } from '../../services/avatarService.js'
import { readableTextOn } from '../../utils/color.js'
import { laneLabel } from '../../utils/salonLoad.js'

/** Staff member as an index card: name on the tab, photo, favourite services, current load */
export function StaffIndexCard({ member, skills, expert, lane, selected, onClick }) {
  const ink = readableTextOn(member.color)
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className="flex min-w-0 flex-col text-left">
      <span className="max-w-[85%] truncate rounded-t-xl px-3 pt-1.5 pb-1 font-bold" style={{ background: member.color, color: ink }}>
        {member.name}
      </span>
      <span
        className={`relative flex w-full flex-1 flex-col overflow-hidden rounded-b-2xl rounded-tr-2xl border-4 bg-white ${selected ? 'outline outline-4 outline-brand-500' : ''}`}
        style={{ borderColor: member.color }}
      >
        {member.avatar_path ? (
          <img src={avatarUrl(member.avatar_path)} alt="" className="aspect-square w-full object-cover" />
        ) : (
          <span aria-hidden="true" className="flex aspect-square w-full items-center justify-center text-7xl font-black" style={{ background: member.color, color: ink }}>
            {member.name.charAt(0).toUpperCase()}
          </span>
        )}
        {selected && (
          <span className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-brand-500 text-white">
            <Check size={20} strokeWidth={3} aria-hidden="true" />
          </span>
        )}
        <span className="flex flex-1 flex-col gap-1 p-3">
          {expert && <span className="self-start rounded-full bg-ticket-400 px-2.5 py-0.5 text-xs font-bold text-brand-900">Experte dafür</span>}
          {skills.length > 0 && <span className="text-sm font-semibold leading-snug">{skills.join(', ')}</span>}
          {member.bio && <span className="line-clamp-2 text-xs text-gray-600">{member.bio}</span>}
          {lane && <span className="mt-auto pt-1 text-xs text-gray-500">{laneLabel(lane)}</span>}
        </span>
      </span>
    </button>
  )
}
