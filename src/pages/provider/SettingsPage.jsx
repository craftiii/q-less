import { useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { ChevronRight, MapPin, ShieldCheck, User, Users } from 'lucide-react'
import { useProviderStore } from '../../store/providerStore.js'
import { useAuthStore } from '../../store/authStore.js'
import { saveBanner, updateProvider } from '../../services/providerService.js'
import { PLAN_LABELS, licenseState } from '../../utils/license.js'
import { useSalonLocation } from '../../hooks/useSalonLocation.js'
import { AppShell } from '../../components/layout/AppShell.jsx'
import { Header } from '../../components/layout/Header.jsx'
import { LogoutButton } from '../../components/layout/LogoutButton.jsx'
import { BottomNav } from '../../components/layout/BottomNav.jsx'
import { BannerCard } from '../../components/provider/BannerCard.jsx'
import { LicenseNotice } from '../../components/provider/LicenseNotice.jsx'
import { SupportCard } from '../../components/support/SupportCard.jsx'
import { TodayCard } from '../../components/provider/TodayCard.jsx'
import { Card } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Spinner } from '../../components/ui/Spinner.jsx'

export default function SettingsPage() {
  const { provider, setProvider } = useProviderStore()
  const { isPlatformAdmin, support } = useAuthStore()
  const [name, setName] = useState(provider?.name ?? '')
  const [address, setAddress] = useState(provider?.address ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const location = useSalonLocation(async position => setProvider(await updateProvider(provider.id, position)))
  const hasLocation = provider?.lat != null

  const checkInUrl = provider ? `${window.location.origin}/check-in/${provider.qr_token}` : ''

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    const updated = await updateProvider(provider.id, { name, address })
    setProvider(updated)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    setSaving(false)
  }

  return (
    <AppShell>
      <Header title="Salon" action={!support && <LogoutButton />} />
      <LicenseNotice provider={provider} />
      <div className="flex-1 p-4 space-y-4">
        {provider && <TodayCard providerId={provider.id} />}
        <BannerCard path={provider?.banner_path} onSave={async blob => setProvider(await saveBanner(provider, blob))} />

        <Card>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="field-label">Name</label>
              <input
                className="field"
                value={name} onChange={e => setName(e.target.value)} required
              />
            </div>
            <div>
              <label className="field-label">Adresse</label>
              <input
                className="field"
                value={address} onChange={e => setAddress(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? <Spinner size="sm" /> : saved ? 'Gespeichert' : 'Speichern'}
            </Button>
          </form>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg font-bold">Standort für Karte und Wegzeit</h2>
          <p className="flex gap-2 text-sm text-gray-600">
            <MapPin size={20} className="shrink-0 text-brand-500" aria-hidden="true" />
            {hasLocation
              ? <a className="underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${provider.lat},${provider.lng}`}>Gespeichert. Auf der Karte prüfen</a>
              : 'Noch nicht festgelegt. Kunden sehen erst danach, wie lange sie zu dir brauchen.'}
          </p>
          {location.canSearchAddress && (
            <Button variant="secondary" className="w-full" disabled={location.busy || !provider?.address}
              onClick={() => location.fromAddress(provider.address)}>
              Aus der Adresse übernehmen
            </Button>
          )}
          <Button variant="secondary" className="w-full" disabled={location.busy} onClick={location.fromHere}>
            {location.busy ? <Spinner size="sm" /> : 'Ich bin gerade im Salon'}
          </Button>
          {location.error && <p className="text-sm text-red-700" role="alert">{location.error}</p>}
        </Card>

        <Card className="flex flex-col items-center gap-4">
          <h2 className="self-start text-lg font-bold">QR-Code zum Einreihen</h2>
          {checkInUrl && (
            <div id="qr-canvas">
              <QRCodeSVG value={checkInUrl} size={200} />
            </div>
          )}
          <p className="text-xs text-gray-500 break-all text-center">{checkInUrl}</p>
          <div className="flex gap-2 w-full">
            <Button
              variant="secondary" className="flex-1 px-3 text-sm"
              onClick={() => navigator.clipboard.writeText(checkInUrl)}
            >
              Link kopieren
            </Button>
            <Button
              variant="secondary" className="flex-1 px-3 text-sm"
              onClick={() => {
                const svg = document.querySelector('#qr-canvas svg')
                if (!svg) return
                const size = 512
                const clone = svg.cloneNode(true)
                clone.setAttribute('width', size)
                clone.setAttribute('height', size)
                const svgStr = new XMLSerializer().serializeToString(clone)
                const blob = new Blob([svgStr], { type: 'image/svg+xml' })
                const canvas = document.createElement('canvas')
                canvas.width = size; canvas.height = size
                const ctx = canvas.getContext('2d')
                ctx.fillStyle = '#ffffff'
                ctx.fillRect(0, 0, size, size)
                const img = new Image()
                img.onload = () => {
                  ctx.drawImage(img, 0, 0, size, size)
                  const a = document.createElement('a')
                  a.href = canvas.toDataURL('image/png')
                  a.download = 'q-less-qr.png'
                  a.click()
                  URL.revokeObjectURL(img.src)
                }
                img.src = URL.createObjectURL(blob)
              }}
            >
              Bild speichern
            </Button>
          </div>
        </Card>

        <a href={checkInUrl} target="_blank" rel="noreferrer" className="block">
          <Button variant="secondary" className="w-full" tabIndex={-1}>Check-in-Seite öffnen</Button>
        </a>

        <Link to={`/salon/${provider?.qr_token}`} className="flex min-h-14 items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 font-semibold">
          <Users size={22} className="text-brand-500" aria-hidden="true" />
          Auslastung, wie Kunden sie sehen
          <ChevronRight size={22} className="ml-auto text-gray-400" aria-hidden="true" />
        </Link>

        {/* Both belong to the person who is logged in, not to the salon a supporter is visiting */}
        {!support && <SupportCard />}

        {provider && (
          <p className="px-1 text-sm text-gray-500">Lizenz: {PLAN_LABELS[provider.plan_type]}, {licenseState(provider).label}</p>
        )}

        {isPlatformAdmin && !support && (
          <Link to="/admin" className="flex min-h-14 items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 font-semibold">
            <ShieldCheck size={22} className="text-brand-500" aria-hidden="true" />
            Adminportal
            <ChevronRight size={22} className="ml-auto text-gray-400" aria-hidden="true" />
          </Link>
        )}

        {!support && <Link to="/account" className="flex min-h-14 items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 font-semibold">
          <User size={22} className="text-brand-500" aria-hidden="true" />
          E-Mail und Passwort
          <ChevronRight size={22} className="ml-auto text-gray-400" aria-hidden="true" />
        </Link>}

      </div>
      <BottomNav />
    </AppShell>
  )
}
