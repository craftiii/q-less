import { ImagePlus } from 'lucide-react'
import { useImageUpload } from '../../hooks/useImageUpload.js'
import { bannerJpeg } from '../../utils/imageResize.js'
import { Button } from '../ui/Button.jsx'
import { Card } from '../ui/Card.jsx'
import { SalonBanner } from '../ui/SalonBanner.jsx'
import { Spinner } from '../ui/Spinner.jsx'

export function BannerCard({ path, onSave }) {
  const { busy, error, choose, remove, inputProps } = useImageUpload(bannerJpeg, onSave)
  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-bold">Banner</h2>
      <SalonBanner path={path} className="rounded-xl" />
      <p className="text-sm text-gray-600">Kunden sehen es oben beim Einreihen und auf ihrer Wartemarke. Am besten ein breites Bild, die Mitte bleibt sichtbar.</p>
      <input {...inputProps} aria-label="Banner auswählen" />
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" disabled={busy} onClick={choose}>
          {busy ? <Spinner size="sm" /> : <ImagePlus size={20} aria-hidden="true" />}{path ? 'Ändern' : 'Bild hochladen'}
        </Button>
        {path && <Button variant="danger" disabled={busy} onClick={remove}>Entfernen</Button>}
      </div>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    </Card>
  )
}
