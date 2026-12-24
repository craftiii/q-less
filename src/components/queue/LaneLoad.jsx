import { User } from 'lucide-react'
import { Avatar } from '../ui/Avatar.jsx'
import { Card } from '../ui/Card.jsx'
import { ProgressBar } from '../ui/ProgressBar.jsx'
import { useNow } from '../../hooks/useNow.js'
import { laneLabel, minutesLeft, peopleLabel, progressPercent } from '../../utils/salonLoad.js'

const MAX_ICONS = 6

/** Queue of one staff member as seen by customers: running treatment, people waiting, wait time */
export function LaneLoad({ lane, member }) {
  const now = useNow()
  return (
    <Card>
      <div className="flex items-center gap-3">
        {member && <Avatar name={member.name} color={member.color} path={member.avatar_path} />}
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold leading-snug">{member?.name ?? 'Warteschlange'}</p>
          <p className="text-sm text-gray-500">{laneLabel(lane)}</p>
        </div>
        <div className="flex shrink-0 items-center text-brand-500" aria-hidden="true">
          {Array.from({ length: Math.min(lane.waiting, MAX_ICONS) }, (_, i) => <User key={i} size={20} className="-ml-1.5" fill="currentColor" />)}
          {lane.waiting > MAX_ICONS && <span className="ml-1 text-sm font-bold">+{lane.waiting - MAX_ICONS}</span>}
        </div>
      </div>
      {lane.running && (
        <div className="mt-3">
          <ProgressBar label="Laufende Behandlung" percent={progressPercent(lane.running, now)} />
          <p className="mt-1 text-sm text-gray-500">Gerade besetzt, noch ca. {minutesLeft(lane.running, now)} Min.</p>
        </div>
      )}
      {lane.waiting > 0 && <p className="mt-1 text-sm text-gray-500">{peopleLabel(lane.waiting)} {lane.waiting === 1 ? 'wartet' : 'warten'}</p>}
    </Card>
  )
}
