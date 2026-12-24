import { useEffect, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, CircleAlert, DoorClosed, Shuffle, Star, Users } from 'lucide-react'
import { getProviderByQrToken } from '../../services/providerService.js'
import { getServices } from '../../services/catalogService.js'
import { getPublicStaff } from '../../services/staffService.js'
import { createEntry } from '../../services/queueService.js'
import { getOrCreateCustomerToken } from '../../utils/qrCodeHelper.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { LegalLinks } from '../../components/legal/LegalLinks.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { SalonBanner } from '../../components/ui/SalonBanner.jsx'
import { SelectRow } from '../../components/ui/SelectRow.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { StateMessage } from '../../components/ui/StateMessage.jsx'
import { StaffIndexCard } from '../../components/staff/StaffIndexCard.jsx'
import { FavoriteButton } from '../../components/customer/FavoriteButton.jsx'
import { useMyCustomer } from '../../hooks/useMyCustomer.js'
import { useSalonLoad } from '../../hooks/useSalonLoad.js'
import { peopleLabel, peopleInQueue } from '../../utils/salonLoad.js'

const ANYONE = 'anyone'
const EXPERT = 'expert'

export default function CheckInPage() {
  const { qrToken } = useParams()
  const navigate = useNavigate()
  const [provider, setProvider] = useState(null)
  const [services, setServices] = useState([])
  const [staff, setStaff] = useState([])
  const [selectedService, setSelectedService] = useState(null)
  const [selectedStaff, setSelectedStaff] = useState(ANYONE) // ANYONE, EXPERT or a staff id
  const [step, setStep] = useState('service') // 'service' | 'staff'
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    getProviderByQrToken(qrToken)
      .then(async p => {
        setProvider(p)
        const [svcs, stf] = await Promise.all([getServices(p.id), getPublicStaff(p.id)])
        setServices(svcs)
        setStaff(stf)
      })
      .catch(setError)
      .finally(() => setLoading(false))
  }, [qrToken])

  const load = useSalonLoad(provider?.id)
  const { customer, setFavorite } = useMyCustomer()
  const experts = staff.filter(m => m.top_service_ids.includes(selectedService))
  // "Experte" sends the customer to somebody, so only to people who take customers from the general queue
  const expertAvailable = experts.some(m => m.takes_pool)
  const needsStaffStep = staff.length > 0 && provider?.staff_assignment === 'customer_choice'

  function handleServiceSelect(serviceId) {
    setSelectedService(serviceId)
    if (selectedStaff === EXPERT) setSelectedStaff(ANYONE) // another service, maybe without an expert
    if (needsStaffStep) setStep('staff')
  }

  async function handleCheckIn() {
    setSubmitting(true)
    try {
      const token = getOrCreateCustomerToken()
      await createEntry({
        providerId: provider.id,
        serviceId: selectedService,
        customerToken: token,
        staffId: [ANYONE, EXPERT].includes(selectedStaff) ? null : selectedStaff,
        expert: selectedStaff === EXPERT,
      })
      navigate(`/status/${token}`)
    } catch (e) {
      setError(e)
      setSubmitting(false)
    }
  }

  if (loading) return <div className="flex h-full items-center justify-center"><Spinner size="lg" /></div>
  if (error) return (
    <AppShell tone="dark">
      <StateMessage icon={CircleAlert} title="Das hat nicht geklappt">
        <p className="text-brand-100 break-words">{error?.message ?? String(error)}</p>
        {/schon an/.test(error?.message) && <Link to={`/status/${getOrCreateCustomerToken()}`} className="py-2 font-semibold underline underline-offset-4">Zu meiner Wartemarke</Link>}
      </StateMessage>
    </AppShell>
  )
  if (provider?.queue_open === false) return (
    <AppShell tone="dark">
      <StateMessage icon={DoorClosed} title={provider.name}>
        <p className="text-lg text-brand-100">Die Warteschlange ist gerade geschlossen. Bitte komm später wieder.</p>
        {customer && <Link to="/salons" className="py-2 font-semibold underline underline-offset-4">Anderen Laden auswählen</Link>}
      </StateMessage>
    </AppShell>
  )

  const readyToCheckIn = step === 'staff' || (!needsStaffStep && selectedService)

  return (
    <AppShell>
      <SalonBanner path={provider?.banner_path} />
      <header className="bleed bg-brand-700 px-5 pt-8 pb-7 text-white" style={{ '--bleed': '#083c3f' }}>
        {customer && <Link to="/me" className="row-action -ml-2.5 -mt-4 mb-1 !text-white"><ArrowLeft size={18} aria-hidden="true" />Mein Profil</Link>}
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-brand-100">Willkommen bei</p>
            <h1 className="text-4xl font-black leading-tight tracking-tight break-words">{provider?.name}</h1>
          </div>
          {customer && <FavoriteButton on={customer.favorites.some(f => f.qr_token === qrToken)} onChange={on => setFavorite(qrToken, on).catch(console.error)} className="-mr-2 text-ticket-400 hover:bg-white/15" />}
        </div>
      </header>

      <div className="flex-1 space-y-3 px-4 py-5">
        {step === 'service' && (
          <>
            {load && (
              <Link to={`/salon/${qrToken}`} className="mb-2 flex min-h-14 items-center gap-3 rounded-2xl bg-brand-50 px-4 font-semibold text-brand-700">
                <Users size={22} aria-hidden="true" />
                {peopleInQueue(load) === 0 ? 'Gerade wartet niemand' : `Gerade ${peopleLabel(peopleInQueue(load))} in der Schlange`}
                <ChevronRight size={22} className="ml-auto" aria-hidden="true" />
              </Link>
            )}
            <h2 className="text-xl font-bold">Wähle eine Leistung</h2>
            {services.map(s => (
              <SelectRow key={s.id} selected={selectedService === s.id} onClick={() => handleServiceSelect(s.id)}>
                <span className="min-w-0">
                  <span className="block text-lg font-semibold leading-snug">{s.name}</span>
                  <span className="block text-sm text-gray-500">ca. {s.duration_min} Min.</span>
                </span>
              </SelectRow>
            ))}
          </>
        )}

        {step === 'staff' && (
          <>
            <button onClick={() => setStep('service')} className="row-action -ml-2.5"><ArrowLeft size={18} aria-hidden="true" />Leistung ändern</button>
            <h2 className="text-xl font-bold">Zu wem möchtest du?</h2>

            {/* Any available option */}
            <SelectRow selected={selectedStaff === ANYONE} onClick={() => setSelectedStaff(ANYONE)}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600">
                <Shuffle size={20} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-lg font-semibold leading-snug">Egal wer</span>
                <span className="block text-sm text-gray-500">Wer zuerst frei ist</span>
              </span>
            </SelectRow>

            {expertAvailable && (
              <SelectRow selected={selectedStaff === EXPERT} onClick={() => setSelectedStaff(EXPERT)}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ticket-400 text-brand-900">
                  <Star size={20} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-lg font-semibold leading-snug">Experte</span>
                  <span className="block text-sm text-gray-500">Macht das am liebsten und besten. Kann länger dauern.</span>
                </span>
              </SelectRow>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              {staff.map(member => (
                <StaffIndexCard
                  key={member.id}
                  member={member}
                  skills={services.filter(s => member.top_service_ids.includes(s.id)).map(s => s.name)}
                  expert={experts.includes(member)}
                  lane={load?.lanes.find(l => l.staff_id === member.id)}
                  selected={selectedStaff === member.id}
                  onClick={() => setSelectedStaff(member.id)}
                />
              ))}
            </div>
          </>
        )}
        <LegalLinks className="pt-4 text-gray-600" />
      </div>

      {readyToCheckIn && (
        <div className="bleed sticky bottom-0 border-t border-gray-200 bg-white p-4" style={{ '--bleed': '#ffffff' }}>
          <Button className="w-full min-h-14 text-lg" disabled={submitting} onClick={handleCheckIn}>
            {submitting ? <Spinner size="sm" /> : 'Jetzt einreihen'}
          </Button>
        </div>
      )}
    </AppShell>
  )
}
