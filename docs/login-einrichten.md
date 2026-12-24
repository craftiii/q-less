# Login einrichten: Google, E-Mail, Roboter-Prüfung

Die App läuft auch ohne diese Schritte. Der Google-Knopf erscheint von allein, sobald Google eingerichtet ist **und** E-Mails bestätigt werden. Schlüssel nie in den Chat oder ins Repo schreiben.

## 1. E-Mail-Versand (zuerst)
1. Konto bei einem Versanddienst anlegen, zum Beispiel Resend.
2. Dort die Domain `qless.cloud` hinzufügen und die angezeigten DNS-Einträge beim Domain-Anbieter eintragen.
3. Einen API-Schlüssel erzeugen.
4. Supabase: Authentication, Emails, SMTP Settings. Absender `hallo@qless.cloud`, bei Resend Host `smtp.resend.com`, Port `465`, Benutzer `resend`, Passwort ist der API-Schlüssel.
5. Claude Bescheid geben: Mails auf Deutsch, Testmail, danach „Confirm email“ einschalten.

## 2. Google
1. Google Cloud Console: Projekt wählen, Zustimmungsbildschirm anlegen (extern, Name Q-Less, Domain `qless.cloud`). Dafür wird der Link zur Datenschutzseite gebraucht.
2. Clients, neuer OAuth-Client, Typ „Webanwendung“.
   - JavaScript-Quelle: `https://qless.cloud`
   - Weiterleitung: `https://kvmburwpgqvthrktaegy.supabase.co/auth/v1/callback`
3. Supabase: Authentication, Sign In / Providers, Google: Client-ID und Secret eintragen, einschalten.
4. App im Zustimmungsbildschirm veröffentlichen, sonst können sich nur Testnutzer anmelden.

## 3. Roboter-Prüfung
1. Cloudflare, Turnstile: Widget für `qless.cloud` anlegen, Modus „Invisible“.
2. Netlify: Umgebungsvariable `VITE_TURNSTILE_SITE_KEY` mit dem Site-Key, neu ausliefern.
3. **Erst danach** Supabase: Authentication, Attack Protection, Captcha einschalten, Turnstile, Secret eintragen. Andersherum kann sich niemand mehr anmelden.

## 4. Zweiter Faktor
Im Adminportal unter „Zweiter Faktor“ mit einer Authenticator-App einrichten. Handy verloren: den Faktor in Supabase unter Authentication, Users löschen.
