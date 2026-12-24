import { LegalPage, LegalSection } from '../../components/legal/LegalPage.jsx'
import { OPERATOR } from '../../config/legal.js'

const LINK = 'font-semibold text-brand-500 underline underline-offset-4'

export default function ImprintPage() {
  const { name, business, street, city, email, phone } = OPERATOR
  return (
    <LegalPage title="Impressum">
      <LegalSection title="Anbieter von Q-Less">
        <address className="not-italic">
          {name}<br />{business}<br />{street}<br />{city}
        </address>
        <p className="text-sm text-gray-600">Angaben nach § 5 DDG</p>
      </LegalSection>
      <LegalSection title="Kontakt">
        <p>E-Mail: <a href={`mailto:${email}`} className={LINK}>{email}</a></p>
        {phone && <p>Telefon: <a href={`tel:${phone.replace(/[^+\d]/g, '')}`} className={LINK}>{phone}</a></p>}
      </LegalSection>
      <LegalSection title="Die Läden auf Q-Less">
        <p>Q-Less stellt die Warteschlange bereit. Für Leistungen, Preise, Termine und Bilder ist der jeweilige Laden selbst verantwortlich.</p>
      </LegalSection>
    </LegalPage>
  )
}
