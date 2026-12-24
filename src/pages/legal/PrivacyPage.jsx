import { Link } from 'react-router-dom'
import { ExternalLink, LegalPage, LegalSection } from '../../components/legal/LegalPage.jsx'
import { OPERATOR, PRIVACY_DATE } from '../../config/legal.js'
import { useGoogleLogin } from '../../hooks/useGoogleLogin.js'
import { mapsAvailable } from '../../services/mapsService.js'
import { captchaAvailable } from '../../services/captchaService.js'

/** Describes what the app really does. A new service or a new column with personal data has to be added here */
export default function PrivacyPage() {
  const { ready: google } = useGoogleLogin()
  return (
    <LegalPage title="Datenschutz">
      <LegalSection title="Kurz gesagt">
        <ul className="list-disc space-y-1 pl-5">
          <li>Einreihen geht ohne Konto und ohne Namen.</li>
          <li>Keine Werbung, keine Besucheranalyse, kein Verkauf von Daten.</li>
          <li>Deinen Standort nutzen wir nur, wenn du ihn freigibst. Gespeichert wird er nicht.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Wer verantwortlich ist">
        <p>Für die Plattform und die Q-Less-Konten: {OPERATOR.name}, {OPERATOR.street}, {OPERATOR.city}, {OPERATOR.email}.</p>
        <p>Für die Warteschlange und die Termine eines Ladens ist dieser Laden verantwortlich. Q-Less verarbeitet die Daten dann in seinem Auftrag (Art. 28 DSGVO).</p>
      </LegalSection>

      <LegalSection title="Beim Aufrufen der Seite">
        <p>Der Server verarbeitet technische Daten wie IP-Adresse, Zeitpunkt, aufgerufene Seite und Browser. Ohne sie kann die Seite nicht ausgeliefert und nicht geschützt werden (Art. 6 Abs. 1 lit. f DSGVO, unser Interesse ist ein sicherer Betrieb).</p>
      </LegalSection>

      <LegalSection title="Wenn du dich einreihst">
        <p>Gespeichert werden Laden, Leistung, gewählter Mitarbeiter, die Zeiten deines Besuchs und ob du drangekommen bist, abgesagt hast oder nicht da warst. Dazu kommt eine zufällige Kennung aus deinem Browser. Deinen Namen fragen wir dabei nicht ab.</p>
        <p>Der Laden braucht das, um dich der Reihe nach dranzunehmen (Art. 6 Abs. 1 lit. b DSGVO). Andere Wartende sehen nur, wie viele vor ihnen sind und wie lange es dauert.</p>
        <p>Gegen massenhaftes Einreihen speichern wir einen Prüfwert deiner IP-Adresse. Er zählt 10 Minuten und wird beim nächsten Einreihen danach gelöscht (Art. 6 Abs. 1 lit. f DSGVO, unser Interesse ist der Schutz vor Missbrauch).</p>
      </LegalSection>

      <LegalSection title="Wenn der Laden einen Termin einträgt">
        <p>Dann speichert der Laden zusätzlich deinen Namen, die Leistung und die Uhrzeit (Art. 6 Abs. 1 lit. b DSGVO). Den Namen sehen nur der Laden und sein Team.</p>
      </LegalSection>

      <LegalSection title="Standort und Kamera">
        <p>Nur mit deiner Erlaubnis im Browser (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie dort jederzeit zurücknehmen, Einreihen geht auch ohne.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Auf der Wartemarke berechnet dein Handy damit den Weg zum Laden.{mapsAvailable && ' Für Karte und Route geht der Standort an Google, siehe unten.'}</li>
          <li>Für „Läden in der Nähe“ schickt dein Handy den Standort an unsere Datenbank. Sie sucht damit die Läden heraus und speichert ihn nicht.</li>
        </ul>
        <p>Der Laden sieht deinen Standort nie. Beim Scannen des QR-Codes wertet dein Handy das Kamerabild selbst aus, es wird nicht übertragen.</p>
      </LegalSection>

      <LegalSection title="Wenn du ein Konto hast">
        <p>Wir speichern deinen Namen, deine E-Mail-Adresse, dein Passwort in verschlüsselter Form, den Zeitpunkt der Anmeldungen, deine Lieblingsläden und deine Besuche (Art. 6 Abs. 1 lit. b DSGVO). Besuche, die vorher als Gast auf demselben Handy liefen, kommen dazu. Läden sehen dein Konto nicht.</p>
        <p>Dazu merken wir uns, mit welchem Einladungscode dein Konto entstanden ist. Wer dich eingeladen hat, sieht nur, wie viele Personen seinen Code genutzt haben. Lädst du selbst ein, speichern wir deinen Code und deine Coins. Der Betreiber sieht dann deinen Namen, deine E-Mail-Adresse und die Zahl deiner Einladungen.</p>
        <p>Ist ein zweiter Faktor eingerichtet, speichern wir auch dessen Schlüssel.</p>
      </LegalSection>

      <LegalSection title="Wenn du in einem Salon arbeitest oder einen hast">
        <p>Vom Salon speichern wir Name, Adresse, Position, Banner, Leistungen und die Anmeldung des Chefs. Vom Team speichern wir Name, Login, Foto, Kurztext, Topskills und die Zahlen zu den eigenen Kunden. Name, Foto, Kurztext und Topskills sehen Kunden bei der Auswahl. Die Zahlen sehen nur der Chef und die Person selbst.</p>
        <p>Für den Salon ist das Teil unserer Vereinbarung (Art. 6 Abs. 1 lit. b DSGVO). Für sein Team ist der Salon verantwortlich.</p>
        <p>Der Support kann einen Salon nur öffnen, wenn der Chef dafür einen Code erzeugt. Beginn und Ende des Zugriffs werden festgehalten.</p>
      </LegalSection>

      <LegalSection title="Was in deinem Browser liegt">
        <p>Wir setzen keine Cookies zur Werbung oder Analyse. Im Speicher deines Browsers liegen:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>die zufällige Kennung deiner Wartemarke,</li>
          <li>deine Anmeldung, bis du dich abmeldest,</li>
          <li>welchen Login du zuletzt genutzt hast.</li>
        </ul>
        <p>Das ist für die Funktionen nötig, die du nutzt (§ 25 Abs. 2 TDDDG). Du kannst es in den Browser-Einstellungen löschen.</p>
      </LegalSection>

      <LegalSection title="Wer uns dabei hilft">
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Supabase:</strong> Datenbank, Anmeldung, Bilder und E-Mails zum Konto. Die Datenbank steht in Irland. Soweit Daten außerhalb der EU verarbeitet werden, gelten die Standardvertragsklauseln der EU. <ExternalLink href="https://supabase.com/legal/dpa">Vertrag zur Datenverarbeitung</ExternalLink></li>
          <li><strong>Netlify, Inc., USA:</strong> liefert die Seite aus. Netlify ist nach dem EU-US Data Privacy Framework zertifiziert. <ExternalLink href="https://www.netlify.com/privacy/">Datenschutz bei Netlify</ExternalLink></li>
          {google && <li><strong>Google Ireland Limited (Anmeldung):</strong> nur wenn du „Mit Google fortfahren“ wählst. Wir bekommen dann Name, E-Mail-Adresse und Profilbild-Adresse, Google erfährt von der Anmeldung. <ExternalLink href="https://policies.google.com/privacy">Datenschutz bei Google</ExternalLink></li>}
          {mapsAvailable && <li><strong>Google Ireland Limited (Karten):</strong> zeigt Karte und Route, wenn du deinen Standort freigibst. Google erhält dann deine IP-Adresse und deinen Standort. <ExternalLink href="https://policies.google.com/privacy">Datenschutz bei Google</ExternalLink></li>}
          {captchaAvailable && <li><strong>Cloudflare, Inc., USA (Turnstile):</strong> prüft beim Anmelden, ob ein Mensch davor sitzt. Cloudflare verarbeitet dafür IP-Adresse und technische Daten deines Browsers (Art. 6 Abs. 1 lit. f DSGVO, unser Interesse ist der Schutz der Konten). <ExternalLink href="https://www.cloudflare.com/privacypolicy/">Datenschutz bei Cloudflare</ExternalLink></li>}
        </ul>
      </LegalSection>

      <LegalSection title="Wie lange wir Daten behalten">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Konto:</strong> bis du es löschst. Das geht jederzeit in deinem Profil. Arbeitest du in einem Salon oder hast einen, bleibt der Login dafür bestehen.</li>
          <li><strong>Salon:</strong> bis der Chef ihn löscht. Dann verschwinden auch Team, Bilder, Termine und Verlauf.</li>
          <li><strong>Besuche und Termine beim Laden:</strong> solange der Laden Q-Less nutzt. Auf Anfrage löschen wir deine früher.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Deine Rechte">
        <p>Du kannst Auskunft, Berichtigung, Löschung, Einschränkung und die Herausgabe deiner Daten verlangen. Eine Einwilligung kannst du jederzeit für die Zukunft widerrufen.</p>
        <p><strong>Widerspruch:</strong> Verarbeiten wir Daten wegen eines berechtigten Interesses, kannst du aus Gründen deiner besonderen Situation widersprechen.</p>
        <p>Eine E-Mail an {OPERATOR.email} genügt. Als Gast nenne uns bitte den Link deiner Wartemarke, sonst finden wir deinen Eintrag nicht.</p>
        <p>Du kannst dich auch bei einer Datenschutzbehörde beschweren, zum Beispiel beim <ExternalLink href="https://www.tlfdi.de">Thüringer Landesbeauftragten für den Datenschutz und die Informationsfreiheit</ExternalLink>, Häßlerstraße 8, 99096 Erfurt.</p>
      </LegalSection>

      <LegalSection title="Musst du Daten angeben?">
        <p>Nein. Ohne Wartemarke können wir dich aber nicht einreihen, ohne E-Mail-Adresse kein eigenes Konto anlegen. Automatische Entscheidungen mit rechtlicher Wirkung gibt es nicht. Die Reihenfolge ergibt sich aus Ankunft, Terminen und Dauer der Leistung.</p>
      </LegalSection>

      <p className="text-sm text-gray-600">Stand: {PRIVACY_DATE} · <Link to="/impressum" className="underline underline-offset-4">Impressum</Link></p>
    </LegalPage>
  )
}
