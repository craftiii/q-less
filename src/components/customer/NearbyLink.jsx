import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { useNearbySalons } from '../../hooks/useNearbySalons.js'

/** Only there if the position is shared and at least two salons are close */
export function NearbyLink({ lat, lng, className = '' }) {
  const salons = useNearbySalons(lat, lng)
  if (!salons?.length) return null
  return (
    <Link to="/nearby" className={`flex min-h-14 items-center justify-center gap-2 rounded-xl font-semibold ${className}`}>
      <MapPin size={20} aria-hidden="true" />{salons.length} Läden in deiner Nähe
    </Link>
  )
}
