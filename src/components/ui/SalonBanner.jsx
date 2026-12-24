import { publicUrl } from '../../services/imageStore.js'

/** Picture of the salon on top of the customer screens, nothing without one */
export function SalonBanner({ path, className = '' }) {
  if (!path) return null
  return <img src={publicUrl('banners', path)} alt="" className={`aspect-[3/1] w-full object-cover ${className}`} />
}
