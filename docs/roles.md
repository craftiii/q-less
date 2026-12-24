# Q-Less: Wer darf was

Fünf Ansichten. Durchgesetzt wird das in der Datenbank (Migrationen 008 bis 022), nicht nur in der Oberfläche.

| Ansicht | Adresse | Login |
|---|---|---|
| Gast | `/check-in/…`, `/status/…`, `/salon/…`, `/nearby`, `/scan` | keiner |
| Nutzer | `/me` | Google oder E-Mail, freiwillig, mit Einladungscode (`/join`). Jedes eigene Konto fängt hier an |
| Angestellter | `/staff` | eigenes Konto mit Code vom Chef (`/upgrade/team`), oder Benutzername vom Chef |
| Laden | `/provider` | eigenes Konto (`/upgrade/salon`) |
| Admin | `/admin` | Eintrag in `platform_admins`, nur von Hand |

| Funktion | Gast | Nutzer | Angestellter | Chef | Admin |
|---|---|---|---|---|---|
| Einreihen, eigene Wartemarke, Auslastung, Weg zum Salon | ja | ja | ja | ja | ja |
| Läden in der Nähe (Standort frei, mindestens zwei im Umkreis von 10 km) | ja | ja | ja | ja | ja |
| Laden suchen | nein | ja | ja | ja | ja |
| Eigene Besuche, Lieblingsläden | nein | ja | mit Kundenprofil | mit Kundenprofil | mit Kundenprofil |
| Schlange des Salons sehen | nein | nein | ja | ja | mit Code |
| Kunden aufrufen, abschließen, entfernen | nein | nein | eigene | alle | mit Code |
| Termine eintragen und absagen | nein | nein | eigene | alle | mit Code |
| Kalender mit allen Terminen | nein | nein | nein, nur Tagesliste | ja | mit Code |
| Statistik und Verlauf | nein | nein | eigene | Salon und jeder Mitarbeiter | mit Code |
| Eigenes Profil: Foto, Text, Topskills | nein | Name | ja | ja, als Karte im Team | nein |
| Kunden aus der allgemeinen Schlange an/aus | nein | nein | wenn der Chef es erlaubt | für alle | mit Code |
| Team, Leistungen, Banner, Standort, Öffnen/Schließen | nein | nein | nein | ja | mit Code |
| Supportcode erzeugen, Zugriff beenden | nein | nein | nein | ja | nein |
| Salon und Konto löschen | nein | nein | nein | ja, mit Passwort und Salonname | nein, auch nicht mit Code |
| Freunde einladen, Coins sammeln | nein | freigeschaltet | freigeschaltet, mit Kundenprofil | freigeschaltet, mit Kundenprofil | freigeschaltet, mit Kundenprofil |
| Einladungscodes erzeugen, Werber freischalten | nein | nein | nein | nein | ja |
| Neuen Salon oder neuen Namen freigeben | nein | nein | nein | nein | ja |
| Lizenz, Sperre, Notiz je Salon | nein | nein | nein | nur ansehen (ohne Notiz) | ja |

## Regeln

- **Chef arbeitet mit:** Im Team auf der eigenen Karte „Das bin ich“ wählen. Danach wechselt er in der Schlange zwischen „Laden“ und „Meine Kunden“.
- **Allgemeine Schlange:** Wer den Haken nicht hat, bekommt nur Kunden, die ihn direkt wählen, auch keine über „Experte“. Hat ihn gerade niemand im Einsatz, bekommen alle diese Kunden, damit keiner liegen bleibt.
- **Supportcode:** 8 Zeichen, einmal gültig, 30 Minuten einlösbar, danach 60 Minuten Vollzugriff auf genau diesen Salon. Der Chef sieht das und kann es jederzeit beenden. Fünf falsche Codes sperren die Eingabe für 15 Minuten.
- **Ohne Code** sieht der Admin je Salon: Name, Adresse, E-Mail, Lizenz, Zahl der Mitarbeiter, Zahl der Kunden in 30 Tagen.
- **Einladungscode:** Neue Profile und Salons nur mit Code, geprüft in `save_my_customer` und in der Regel für neue Salons. Ein Login ohne Code kann nichts anlegen. Admin-Codes gelten 30 Tage für 1 bis 500 Personen. Ein Werber hat genau einen Code, ein neuer ersetzt ihn. Gelöschte Konten geben keinen Platz und keine Coins zurück. Wer schon Profil, Salon, Teamkarte oder Adminrecht hat, braucht keinen.
- **Mitarbeitercode:** 8 Zeichen, je Karte, einmal gültig, 24 Stunden. Nach fünf falschen Codes 15 Minuten Pause. Ein Konto gehört zu höchstens einem Salon. Chef und Angestellter können die Verbindung lösen, das Konto bleibt.
- **Impressum und Datenschutz:** `/impressum` und `/datenschutz` gehen immer auf, auch vor dem zweiten Faktor. Angaben in `src/config/legal.js`. Neuer Dienst oder neue personenbezogene Spalte: `PrivacyPage.jsx` ergänzen.
- **Zweiter Faktor:** Wer einen eingerichtet hat, bekommt ohne Code (aal2) keinen Zugriff auf Adminportal und Salon, auch nicht direkt über die Datenbank.
- **Neuer Salon:** Der Chef kann alles einrichten. Bis zur Freigabe im Adminportal erscheint der Salon nicht in Suche und Nähe und nimmt keine Laufkunden an.
- **Lizenz abgelaufen oder gesperrt:** keine neuen Laufkunden. Wer schon ansteht, wird bedient, Daten und Termine bleiben erreichbar.
- **Nutzerkonto:** Der Salon sieht weder Namen noch Konto.
- **Admin in jeder Rolle:** über den eigenen Salon und das eigene Kundenprofil, verlinkt im Adminportal. Fremde Salons nur mit Code.
