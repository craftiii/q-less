import { useEffect, useState, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { BellRing, Check, Hand, MapPin } from 'lucide-react'
import { getEntry, cancelEntry } from '../../services/queueService.js'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import { useNotification } from '../../hooks/useNotification.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { CustomerTicket } from '../../components/queue/CustomerTicket.jsx'
import { StateMessage } from '../../components/ui/StateMessage.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'
import { GPS_STATE, QUEUE_STATUS } from '../../config/constants.js'
import { useGeoStore } from '../../store/geoStore.js'

function requestBrowserNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission()
  }
}

function sendBrowserNotification(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/icons/icon-192.png' })
  }
}

export default function QueueStatusPage() {
  const { customerToken } = useParams()
  const [entry, setEntry] = useState(null)
  const [gpsEnabled, setGpsEnabled] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  const [alertBanner, setAlertBanner] = useState(false)
  const prevStaffId = useRef(null)
  const { gpsState } = useGeoStore()

  useEffect(() => {
    requestBrowserNotificationPermission()

    const refresh = () =>
      getEntry(customerToken).then(e => {
        if (prevStaffId.current !== null && prevStaffId.current !== e?.staff_id) {
          sendBrowserNotification(
            'Deine Buchung wurde angepasst',
            'Du wurdest einem anderen Mitarbeiter zugewiesen.',
          )
        }
        prevStaffId.current = e?.staff_id ?? null
        setEntry(e)
      }).catch(console.error)

    refresh()
    const timer = setInterval(refresh, 10_000)
    return () => clearInterval(timer)
  }, [customerToken])

  useGeolocation(gpsEnabled)
  const waitMin = entry?.wait_min
  useNotification({
    waitTimeMin: waitMin,
    customerToken,
    alertSent: entry?.alert_sent,
    providerLat: null,
    providerLng: null,
    onAlert: () => setAlertBanner(true),
  })

  async function handleCancel() {
    setCancelling(true)
    await cancelEntry(customerToken)
    setCancelled(true)
    setCancelling(false)
  }

  if (cancelled) return (
    <AppShell tone="dark">
      <StateMessage icon={Hand} title="Du hast dich ausgereiht.">
        <p className="text-lg text-brand-100">Bis zum nächsten Mal!</p>
      </StateMessage>
    </AppShell>
  )

  if (!entry) return <div className="flex h-full items-center justify-center"><Spinner size="lg" /></div>

  if (entry.status === QUEUE_STATUS.IN_SERVICE) return (
    <AppShell tone="ticket">
      <div className="flex-1 flex flex-col items-center justify-center gap-6 p-6 text-center">
        <BellRing size={72} aria-hidden="true" />
        <h1 className="text-7xl font-black leading-[0.95] tracking-tight">Du bist dran!</h1>
        <p className="text-xl">
          {entry.staff?.name ? <>Bitte zu <strong>{entry.staff.name}</strong> kommen.</> : 'Bitte komm jetzt nach vorn.'}
        </p>
      </div>
    </AppShell>
  )

  if (entry.status === QUEUE_STATUS.DONE || entry.status === QUEUE_STATUS.CANCELLED) return (
    <AppShell tone="dark">
      <StateMessage icon={Check} title="Alles erledigt." />
    </AppShell>
  )

  return (
    <AppShell tone="dark">
      <div className="flex-1 flex flex-col gap-5 px-5 py-6">
        <h1 className="text-center text-xl font-bold">Deine Wartemarke</h1>

        {alertBanner && (
          <div role="alert" className="flex items-center gap-3 rounded-2xl bg-white p-4 text-brand-900">
            <BellRing size={28} className="shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">Du bist gleich dran!</p>
              <p className="text-sm">Mach dich auf den Weg.</p>
            </div>
          </div>
        )}

        <CustomerTicket entry={entry} />

        {gpsState === GPS_STATE.OFF && !gpsEnabled && (
          <div className="rounded-2xl bg-white/10 p-4">
            <p className="mb-3 flex gap-3 text-sm">
              <MapPin size={22} className="shrink-0" aria-hidden="true" />
              GPS aktivieren für rechtzeitige Benachrichtigung, wenn du unterwegs bist.
            </p>
            <Button variant="onDark" className="w-full" onClick={() => setGpsEnabled(true)}>
              GPS aktivieren
            </Button>
          </div>
        )}
        {gpsState === GPS_STATE.PRECISE && (
          <p className="text-center text-sm text-brand-100">GPS aktiv. Wir benachrichtigen dich rechtzeitig.</p>
        )}
        {gpsState === GPS_STATE.COARSE && (
          <p className="text-center text-sm text-ticket-200">GPS ungenau. Wir benachrichtigen dich nach Zeit.</p>
        )}

        <Button variant="onDark" className="mt-auto w-full" disabled={cancelling} onClick={handleCancel}>
          {cancelling ? <Spinner size="sm" /> : 'Ausreihen'}
        </Button>
      </div>
    </AppShell>
  )
}
