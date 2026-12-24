# Passkeys

[Zur Architektur](../README.md) · [Betrieb der Beta](staging.md)

Passkeys sind freiwillig. Mit einem Passkey meldest du dich per Fingerabdruck, Gesichtserkennung oder Gerätesperre an. Dein Passwort und die Authenticator-App bleiben bestehen. Sie sind dein Rückweg, wenn ein Gerät verloren geht.

## Für Mitglieder

**Einrichten.** Öffne [Mein Konto](https://mitte.de/os/konto/sicherheit) und wähle **Passkey hinzufügen**. Bestätige zuerst, dass du es bist: mit Passwort und App-Code oder mit einem vorhandenen Passkey. Wähle danach **Passkey jetzt einrichten**. Der neue Eintrag trägt den Namen deines Browsers und Systems. Du kannst ihn umbenennen. Möglich sind bis zu zehn Passkeys.

**Anmelden.** Geeignete Browser bieten den Passkey im Feld für die E-Mail-Adresse an. Alternativ wählst du **Mit Passkey anmelden**. E-Mail-Adresse, Passwort und App-Code sind dafür nicht nötig. Der Weg mit Passwort und Code bleibt jederzeit offen.

**1Password.** Beim Bestätigen gehören die feste Anmeldeadresse und das aktuelle Passwort zu einem eigenen Formular. Der App-Code ist als Einmalcode markiert und vom Speichern in 1Password ausgenommen. Du kannst einen [Passkey zu einem vorhandenen Login hinzufügen](https://support.1password.com/save-use-passkeys/). Ob ein Passwort zum Speichern angeboten wird, hängt auch von den [Einstellungen der Erweiterung](https://support.1password.com/save-fill-passwords/) ab.

**Entfernen.** Wähle beim Eintrag **Entfernen** und **Jetzt entfernen**. Auch hier bestätigst du, dass du es bist. Der Passkey gilt danach sofort nicht mehr. In der Passwortverwaltung deines Geräts bleibt er sichtbar. Lösche ihn dort selbst.

Eine Bestätigung gilt fünf Minuten und nur in dem Browser, in dem du sie gegeben hast.

## Was bei welchem Verlust hilft

| Situation | Rückweg |
| --- | --- |
| Du wechselst das Gerät | Melde dich auf dem neuen Gerät mit Passwort und App-Code an. Richte dort einen Passkey ein und entferne den alten. Überträgt deine Passwortverwaltung den Passkey, kannst du ihn auf dem neuen Gerät direkt verwenden. |
| Ein Gerät ist verloren, die Authenticator-App hast du noch | Melde dich mit Passwort und App-Code an. Entferne den Passkey und beende unter **Angemeldete Geräte** die Sitzung des verlorenen Geräts. Das Entfernen allein beendet keine Sitzung. |
| Zusätzlich fehlt dir das Passwort | Wähle **Passwort vergessen?** und bestätige den Code aus der E-Mail. Danach meldest du dich mit dem neuen Passwort und dem App-Code an. Alle Passkeys und Sitzungen sind dann gelöscht. |
| Die Authenticator-App ist verloren, ein Passkey funktioniert noch | Du kannst dich mit dem Passkey anmelden. Die App kannst du nicht selbst zurücksetzen. Wende dich an die Verwaltung, solange du noch Zugang hast. Setze bis dahin dein Passwort nicht zurück, denn das löscht den Passkey. |
| Das letzte Gerät mit Passkey und App ist verloren | Wende dich an die Verwaltung. Die Verwaltung kann das Konto sperren. Die Sperre löscht alle Passkeys. Für das Zurücksetzen der Authenticator-App gibt es in MITTE OS bisher keinen Ablauf. Ein Code per E-Mail allein genügt dafür nicht. |

## Entscheidung: Ein Passkey ersetzt Passwort und App-Code

Der Dienst nimmt einen Passkey nur an, wenn das Gerät die Person geprüft hat. Damit kommen zwei Merkmale zusammen: der Besitz des Schlüssels und die Biometrie oder Gerätesperre. Der Schlüssel ist an die Domain gebunden. Eine nachgebaute Anmeldeseite kann ihn nicht verwenden. Einen App-Code könnte sie dagegen abfragen und weiterreichen. Ein zusätzlicher App-Code würde die Anmeldung erschweren, ohne sie wesentlich sicherer zu machen.

**Geprüfte Alternativen**

- **Passkey statt Passwort, App-Code bleibt Pflicht.** Dieser Weg ist umständlicher und schützt kaum besser. Der Code lässt sich auf einer falschen Seite abgreifen, der Passkey nicht.
- **Passkey nur als zweiter Faktor nach dem Passwort.** Das Passwort bliebe bei jeder Anmeldung nötig. Der Vorteil für Mitglieder wäre gering.
- **Anmeldung über Supabase umbauen.** Supabase prüft bisher Passwort und App-Code. Die Sitzungen stellt MITTE OS selbst aus. Eine eigene Prüfung passt deshalb in den vorhandenen Ablauf und lässt bestehende Konten unberührt.

**Offene Einwände**

- Passkeys können über iCloud, Google oder eine Passwortverwaltung auf mehrere Geräte gelangen. Ihr Schutz hängt dann auch von diesem Konto ab. Die Liste weist darauf hin. Wir schließen solche Passkeys nicht aus, weil sie den Gerätewechsel erleichtern.
- Wer die Gerätesperre kennt und das Gerät hat, kommt in das Konto. Verlorene Geräte daher zügig entfernen.
- Der Dienst verlangt keinen Nachweis über den Hersteller des Geräts. Er vertraut der Angabe des Geräts, dass die Person geprüft wurde.
- Beim Einrichten oder Entfernen eines Passkeys verschicken wir keine E-Mail. Das Protokoll hält beide Vorgänge fest.

## Wiederherstellung

Nach dem Code per E-Mail und dem neuen Passwort ist weiterhin der App-Code nötig. Mit einem E-Mail-Code lässt sich weder eine Sitzung öffnen noch ein Passkey einrichten.

Passwortwechsel und Kontosperre löschen alle Passkeys. Andernfalls könnte ein heimlich eingerichteter Passkey den Wechsel überstehen. Bei Verlust der Authenticator-App kann das den letzten Zugang entfernen. Deshalb erklären wir die Folgen beim Anfordern des Codes und vor der Passwortänderung.

### Vorschlag für die Wiederherstellung des zweiten Faktors

Dieser Ablauf ist noch nicht umgesetzt. Er orientiert sich an [OWASP zur Wiederherstellung und zum Wechsel von Anmeldefaktoren](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html#resetting-mfa) und [NIST zur Kontowiederherstellung](https://pages.nist.gov/800-63-4/sp800-63b.html#recovery).

1. Wer noch einen gültigen Passkey oder den alten zweiten Faktor hat, bestätigt die Identität erneut und richtet die neue App ein. Erst nach einem gültigen Code der neuen App wird der bisherige Faktor entfernt.
2. Beim Einrichten bieten wir einmalig verwendbare Wiederherstellungscodes zum getrennten Aufbewahren an. Mit Passwort und einem gültigen Code darf man die neue App einrichten. Ein verbrauchter oder ersetzter Code gilt sofort als ungültig.
3. Fehlen alle Nachweise, erhält die Verwaltung einen Hinweis mit Link zur geschützten Prüfung. Eine Direktnachricht enthält weder Codes noch einen Freigabeknopf. Die Verwaltung prüft die Identität über einen bereits zuvor bekannten unabhängigen Kontaktweg und bestätigt sich erneut. Ohne ausreichenden Nachweis bleibt der Zugang geschützt. Für Verwaltungskonten sollte eine zweite berechtigte Person mitprüfen.
4. Eine Freigabe ist zeitlich begrenzt, einmalig und nur für die Neueinrichtung gültig. Das Mitglied erhält eine Nachricht an die bisherige Adresse. Nach erfolgreicher Wiederherstellung enden alte Sitzungen. Verlorene Anmeldemittel werden ungültig. Wir protokollieren Antrag, Prüfung und Abschluss ohne Codes oder vertrauliche Nachweise.

Vor Freigabe mit Testkonten prüfen, dass abgelaufene und doppelt verwendete Codes, eine fremde Anfrage und die eigene Genehmigung abgelehnt werden. Bei Abbruch während eines normalen Gerätewechsels muss die bisherige Anmeldung weiter funktionieren.

## So prüft der Dienst

Die Prüfung steht in [passkeys.mjs](../apps/staging/passkeys.mjs) und verwendet die Bibliothek [SimpleWebAuthn](https://simplewebauthn.dev/docs/packages/server).

- **Abfrage:** Jede Anmeldung und jede Einrichtung braucht eine neue zufällige Abfrage. Sie gilt fünf Minuten, für einen Browser und für einen Versuch.
- **Herkunft:** Adresse und Domain müssen genau stimmen. Eine Antwort von `staging.mitte.de` gilt nicht auf `mitte.de` und umgekehrt.
- **Schlüssel:** Der Dienst prüft Signatur, Nutzerprüfung und Zähler. Zugelassen sind ES256, EdDSA und RS256. ML-DSA ist in Node noch experimentell und bleibt außen vor.
- **Konto:** Der Passkey muss zum genannten Konto gehören. Gesperrte Konten bleiben ausgeschlossen.
- **Einrichten und Entfernen:** Beides verlangt eine frische Bestätigung. Umbenennen geht ohne sie.
- **Versuche:** Für Bestätigungen gilt dieselbe Begrenzung wie für die Anmeldung mit Passwort.

Die Tabelle `mitte.passkey` enthält den öffentlichen Schlüssel mit Kennung und Zähler, den Namen, die Zeitpunkte und technische Angaben zum Gerät. Biometrische Daten und private Schlüssel verlassen das Gerät nicht. Programme, die sich mit Passwort und App-Code anmelden, funktionieren unverändert.

## Veröffentlichen

Vor dem Update die Weiterleitungen für beide Domains aktualisieren. Sie müssen zusätzlich den jeweiligen Cookie für die Passkey-Abfrage weiterreichen. So verdrängt eine Hintergrundabfrage den laufenden zweiten Faktor einer Passwortanmeldung nicht.

1. **Tabelle anlegen.** Vor dem ersten Start die Ergänzung zu `mitte.passkey` aus [schema.sql](../apps/staging/schema.sql) einspielen, danach die Rechte und die Richtlinie aus [zugriffsrechte.sql](../apps/staging/zugriffsrechte.sql). Ohne die Tabelle startet der Dienst nicht.
2. **Beide Dienste aktualisieren.** Die Testversion nimmt Passkeys zur Anmeldung an. Einrichten, Umbenennen und Entfernen geht nur auf mitte.de.
3. **Mit einem eigenen Konto prüfen.** Einrichten, Anmelden und Entfernen auf den Geräten unten ausprobieren.

**Rückkehr zu einer älteren Fassung:** Ältere Fassungen kennen die Tabelle nicht und löschen Passkeys bei Passwortwechsel und Sperre nicht. Vor der erneuten Veröffentlichung daher alle Einträge in `mitte.passkey` löschen. Mitglieder melden sich mit Passwort und App-Code an und richten ihre Passkeys neu ein.

Die [Datensicherung](datensicherung.md) enthält keine Passkeys. Nach einer Wiederherstellung richten Mitglieder sie neu ein.

## Geprüft und nicht geprüft

Automatische Tests decken Einrichten, Anmelden, Umbenennen, Entfernen, Gerätewechsel, Geräteverlust, gesperrte Konten sowie abgelaufene, wiederholte und gefälschte Antworten ab. Der [Browsertest](../tests/passkey.mjs) nutzt Chrome mit einem virtuellen Gerät. Der [Servertest](../tests/passkey.staging.mjs) verfälscht einzelne Angaben gezielt. Supabase und der Mailversand sind simuliert.

**Noch nicht geprüft:**

- echte Geräte mit Face ID, Touch ID, Android oder Windows Hello
- Safari, Firefox und Sicherheitsschlüssel
- die Übertragung zwischen Geräten durch eine Passwortverwaltung
- die Anmeldung über Cloudflare auf `mitte.de` und `staging.mitte.de`
- die Bestätigung mit einem echten Supabase-Konto

Die lokale Vorschau mit SQLite hat keine Anmeldung und daher auch keine Passkeys.
