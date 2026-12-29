# Privater iPhone-Prüfstand

Der [separate Startpunkt](../apps/staging/iphone-pruefdienst.mjs) ist für eine von Live und Staging getrennte Testmaschine vorgesehen. Er lauscht ausschließlich auf 127.0.0.1. Diese Anleitung richtet weder eine Domain noch einen öffentlichen Dienst ein. Die [lokale Testauswahl in der App](../apps/ios/README.md) funktioniert unabhängig davon.

## Trennung einrichten

1. Einen eigenen PostgreSQL-Cluster auf der Testmaschine anlegen. Nur die leere Datenbank `mitte_test_iphone` mit [Schema](../apps/staging/schema.sql) und fortlaufenden [Migrationen](../apps/staging/migrationen/) vorbereiten. Dafür eine gesonderte Rolle zur Einrichtung verwenden. Dem lokalen Anwendungsbenutzer `mitte_test` die für den Dienst erforderlichen Zugriffsrechte einschließlich der Zeilenregeln zuweisen. Keine Daten aus Live oder Staging importieren.
2. Eine neue lokale Supabase-Instanz für Anmeldung und Medien auf `http://127.0.0.1:54321` installieren. Alle externen Mailwege deaktivieren. Dort nur die zwei bestätigten Testkonten `kim@example.org` und `lea@example.org` mit eigenen Testpasswörtern einrichten. In der Testdatenbank dieselben E-Mail-Adressen mit den jeweiligen Supabase-UUIDs als `uid` und den Namen „Kim Meyer“ und „Lea Hahn“ in `mitte.konto` anlegen. Den zweiten Faktor im Testkonto einrichten. Der Dienst prüft beim Start Konten und Tabellen.
3. Im lokalen Supabase-Speicher den privaten Bucket `mitte-staging` mit 10 MiB pro Datei und den MIME-Typen aus `medienformate` in [medien.mjs](../apps/api/medien.mjs) anlegen. Der Name ist Teil der bestehenden Anbindung. Die Instanz ist ausschließlich lokal. Der Prüfdienst hat keinen Mailversand, keinen Zugriff auf LiveKit und keine Virenprüfung. PDF-, Markdown- und Video-Uploads bleiben daher gesperrt. Die automatisierten Tests verwenden eigene Ersatzdienste.
4. Eine vom Betrieb getrennte Prozessumgebung mit den unten aufgeführten Variablen verwenden. Nach `npm ci` im Hauptverzeichnis mit `node apps/staging/iphone-pruefdienst.mjs` starten. Ein laufender Prozess lauscht auf `127.0.0.1:8731`. Das Programm ändert kein Schema und legt keine Nutzer an.
5. Für einen freigegebenen Gerätetest einen eigenen HTTPS-Host mit gültigem Zertifikat und einem lokalen Reverse Proxy einrichten. Nur die vorgesehenen Testgeräte zulassen. Der Proxy muss `Host` und die tatsächliche HTTPS-Herkunft beibehalten, von außen gesetzte `X-Mitte-Herkunft` und `X-Mitte-Besucher` verwerfen und selbst das Prüfgeheimnis und die Client-IP setzen. Keine Tokens, URL-Parameter, Cookies oder Nutzdaten protokollieren. Kein Caching. Die Zuordnungsdatei für die konkrete App-Kennung unter `/.well-known/apple-app-site-association` mit den iPhone-Pfaden aus [zuordnung.mjs](../apps/macos/zuordnung.mjs) direkt auf diesem Host ohne Umleitung bereitstellen. Apples Abruf der öffentlichen Zuordnungsdatei zulassen.
6. Den Testhost als `MITTE_DIENST` und `MITTE_NETZ=JA` im internen Build konfigurieren. Mit Kim in der App, Lea im Browser und zusätzlich Kim im zweiten Browserfenster den Aufgabenablauf, parallele Änderungen, Fassungskonflikt, Gerätesperre und Mindestbuild prüfen. Neue Regel nur im Testprozess laden. Zum Zurücksetzen die vorherige Regel wiederherstellen und den Testprozess neu starten.

| Variable | Wert auf der isolierten Testmaschine |
| --- | --- |
| `MITTE_PROBE_DOMAIN` | Hostname mit Präfix `iphone-test.`, ohne Protokoll und Pfad |
| `MITTE_PROBE_SOCKET`, `MITTE_PROBE_PORT` | Absoluter lokaler Unix-Socket-Ordner und Port des Prüfclusters |
| `MITTE_PROBE_PUBLIC`, `MITTE_PROBE_SECRET` | Nur aus der lokalen Supabase-Instanz, niemals in Git oder der App |
| `MITTE_PROBE_WEITERLEITUNG` | Eigenes zufälliges Geheimnis ab 32 Zeichen, nur für Proxy und Prüfdienst |
| `MITTE_PROBE_IOS` | JSON mit `minimumBuild`, `latestBuild`, `latestVersion` und einem tatsächlichen TestFlight-Einladungslink als `updateUrl` |

Die automatische Prüfung `node --test tests/iphone-pruefdienst.test.mjs` verwendet simulierte Dienstabhängigkeiten und einen Loopback-Port. Die [Integrationstests](iphone-zugang.md) verwenden eine eigene kurzlebige PostgreSQL-Datenbank. Deren simulierte Anmeldung und Dateiprüfung niemals nach außen freigeben. Ein erfolgreiches Testergebnis ersetzt keine Abnahme von TLS, Supabase, Apple-Rücksprung und Geräteanmeldung am eingerichteten Prüfstand.
