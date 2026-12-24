import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CircleAlert } from 'lucide-react'
import { getProviderByQrToken } from '../../services/providerService.js'
import { getPublicStaff } from '../../services/staffService.js'
import { useSalonLoad } from '../../hooks/useSalonLoad.js'
import { peopleInQueue } from '../../utils/salonLoad.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { LegalLinks } from '../../components/legal/LegalLinks.jsx'
import { LaneLoad } from '../../components/queue/LaneLoad.jsx'
import { FavoriteButton } from '../../components/customer/FavoriteButton.jsx'
import { useMyCustomer } from '../../hooks/useMyCustomer.js'
import { SalonBanner } from '../../components/ui/SalonBanner.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { StateMessage } from '../../components/ui/StateMessage.jsx'

/** Public: how busy is my salon right now? Shows numbers and times, never who or what */
export default function SalonLoadPage() {
  const { qrToken } = useParams()
  const [provider, setProvider] = useState(null)
  const [staff, setStaff] = useState([])
  const [error, setError] = useState(null)
  const load = useSalonLoad(provider?.id)
  const { customer, setFavorite } = useMyCustomer()

  useEffect(() => {
    getProviderByQrToken(qrToken)
      .then(async p => { setStaff(await getPublicStaff(p.id)); setProvider(p) })
      .catch(setError)
  }, [qrToken])

  if (error) return (
    <AppShell tone="dark">
      <StateMessage icon={CircleAlert} title="Das hat nicht geklappt"><p className="text-brand-100">{error.message}</p></StateMessage>
    </AppShell>
  )
  if (!provider || !load) return <div className="flex h-full items-center justify-center"><Spinner size="lg" /></div>

  return (
    <AppShell>
      <SalonBanner path={provider.banner_path} />
      <header className="bleed bg-brand-700 px-5 pt-8 pb-7 text-white" style={{ '--bleed': '#083c3f' }}>
        <div className="flex min-h-12 items-center justify-between gap-3">
          <h1 className="text-xl font-bold">{provider.name}</h1>
          {customer && <FavoriteButton on={customer.favorites.some(f => f.qr_token === qrToken)} onChange={on => setFavorite(qrToken, on).catch(console.error)} className="-mr-2 text-ticket-400 hover:bg-white/15" />}
        </div>
        <p className="mt-2 flex items-end gap-3">
          <span className="text-7xl font-black leading-[0.85] tracking-tighter tabular-nums">{peopleInQueue(load)}</span>
          <span className="font-semibold leading-tight">{peopleInQueue(load) === 1 ? 'Person' : 'Personen'}<br />gerade in der Schlange</span>
        </p>
        <p className="mt-3 text-sm text-brand-100">{load.in_service} in Behandlung, {load.waiting} wartend</p>
      </header>
      <div className="flex-1 space-y-3 px-4 py-5">
        {load.lanes.map(lane => (
          <LaneLoad key={lane.staff_id ?? 'salon'} lane={lane} member={staff.find(m => m.id === lane.staff_id)} />
        ))}
        <LegalLinks className="pt-4 text-gray-600" />
      </div>
      <div className="bleed sticky bottom-0 border-t border-gray-200 bg-white p-4" style={{ '--bleed': '#ffffff' }}>
        {provider.queue_open === false
          ? <p className="text-center font-semibold">Die Warteschlange ist gerade geschlossen.</p>
          : <Link to={`/check-in/${qrToken}`} className="flex min-h-14 items-center justify-center rounded-xl bg-brand-500 text-lg font-semibold text-white hover:bg-brand-600">Einreihen</Link>}
      </div>
    </AppShell>
  )
}
