import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, CircleAlert, DoorClosed, Shuffle } from 'lucide-react'
import { getProviderByQrToken } from '../../services/providerService.js'
import { getServices } from '../../services/catalogService.js'
import { getPublicStaff } from '../../services/staffService.js'
import { createEntry } from '../../services/queueService.js'
import { getOrCreateCustomerToken } from '../../utils/qrCodeHelper.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Avatar } from '../../components/ui/Avatar.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { SelectRow } from '../../components/ui/SelectRow.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { StateMessage } from '../../components/ui/StateMessage.jsx'

export default function CheckInPage() {
  const { qrToken } = useParams()
  const navigate = useNavigate()
  const [provider, setProvider] = useState(null)
  const [services, setServices] = useState([])
  const [staff, setStaff] = useState([])
  const [selectedService, setSelectedService] = useState(null)
  const [selectedStaff, setSelectedStaff] = useState(null) // null = auto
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

  const needsStaffStep = staff.length > 0 && provider?.staff_assignment === 'customer_choice'

  function handleServiceSelect(serviceId) {
    setSelectedService(serviceId)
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
        staffId: selectedStaff,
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
      </StateMessage>
    </AppShell>
  )
  if (provider?.queue_open === false) return (
    <AppShell tone="dark">
      <StateMessage icon={DoorClosed} title={provider.name}>
        <p className="text-lg text-brand-100">Die Warteschlange ist gerade geschlossen. Bitte komm später wieder.</p>
      </StateMessage>
    </AppShell>
  )

  const readyToCheckIn = step === 'staff' || (!needsStaffStep && selectedService)

  return (
    <AppShell>
      <header className="bleed bg-brand-700 px-5 pt-8 pb-7 text-white" style={{ '--bleed': '#083c3f' }}>
        <p className="text-brand-100">Willkommen bei</p>
        <h1 className="text-4xl font-black leading-tight tracking-tight">{provider?.name}</h1>
      </header>

      <div className="flex-1 space-y-3 px-4 py-5">
        {step === 'service' && (
          <>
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
            <SelectRow selected={selectedStaff === null} onClick={() => setSelectedStaff(null)}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600">
                <Shuffle size={20} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-lg font-semibold leading-snug">Egal</span>
                <span className="block text-sm text-gray-500">Wer zuerst frei ist</span>
              </span>
            </SelectRow>

            {staff.map(member => (
              <SelectRow key={member.id} selected={selectedStaff === member.id} onClick={() => setSelectedStaff(member.id)}>
                <Avatar name={member.name} color={member.color} />
                <span className="text-lg font-semibold min-w-0">{member.name}</span>
              </SelectRow>
            ))}
          </>
        )}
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
