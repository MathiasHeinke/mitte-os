# Privater iPhone-Prüfstand

Der [separate Startpunkt](../apps/staging/iphone-test-service.mjs) dient Browser- und API-Tests mit erfundenen Daten auf einer von Live und Staging getrennten Maschine. Er lauscht ausschließlich auf `127.0.0.1`. Diese Anleitung richtet weder eine Domain noch einen öffentlichen Dienst ein.

Die [Release-App](../apps/ios/README.md) unterstützt ausschließlich `https://mitte.de`. Sie enthält keine Testdaten. Ein abweichendes `MITTE_SERVICE` sperrt die Anmeldung auch in TestFlight. Für die automatisierten [Integrationstests](iphone-access.md#lokal-prüfen) ist dieser zusätzliche Prüfstand nicht erforderlich.

## Trennung einrichten

1. Einen eigenen PostgreSQL-Cluster auf der Testmaschine anlegen. Nur die leere Datenbank `mitte_test_iphone` mit [Schema](../apps/staging/schema.sql) und fortlaufenden [Migrationen](../apps/staging/migrations/) vorbereiten. Dafür eine gesonderte Rolle zur Einrichtung verwenden. Dem lokalen Anwendungsbenutzer `mitte_test` die für den Dienst erforderlichen Zugriffsrechte einschließlich der Zeilenregeln zuweisen. Keine Daten aus Live oder Staging importieren.
2. Eine neue lokale Supabase-Instanz für Anmeldung und Medien auf `http://127.0.0.1:54321` installieren. Alle externen Mailwege deaktivieren. Dort nur die zwei bestätigten Testkonten `kim@example.org` und `lea@example.org` mit eigenen Testpasswörtern einrichten. In der Testdatenbank dieselben E-Mail-Adressen mit den jeweiligen Supabase-UUIDs als `uid` und den Namen „Kim Meyer“ und „Lea Hahn“ in `mitte.konto` anlegen. Den zweiten Faktor im Testkonto einrichten. Der Dienst prüft beim Start Konten und Tabellen.
3. Im lokalen Supabase-Speicher den privaten Bucket `mitte-staging` mit 10 MiB pro Datei und den MIME-Typen aus `medienformate` in [media.mjs](../apps/api/media.mjs) anlegen. Der Name ist Teil der bestehenden Anbindung. Die Instanz ist ausschließlich lokal. Der Prüfdienst hat keinen Mailversand und keine Virenprüfung. Video ist standardmäßig ausgeschaltet. PDF-, Markdown- und Video-Uploads bleiben daher gesperrt. Die automatisierten Tests verwenden eigene Ersatzdienste.
4. Eine vom Betrieb getrennte Prozessumgebung mit den unten aufgeführten Variablen verwenden. Nach `npm ci` im Hauptverzeichnis mit `node apps/staging/iphone-test-service.mjs` starten. Ein laufender Prozess lauscht auf `127.0.0.1:8731`. Das Programm ändert kein Schema und legt keine Nutzer an.
5. Für den Browser einen privaten HTTPS-Host mit gültigem Zertifikat und einem lokalen Reverse Proxy einrichten. Nur die vorgesehenen Testgeräte zulassen. Der Proxy muss `Host` und die tatsächliche HTTPS-Herkunft beibehalten, von außen gesetzte `X-Mitte-Herkunft` und `X-Mitte-Besucher` verwerfen und selbst das Prüfgeheimnis und die Client-IP setzen. Keine Tokens, URL-Parameter, Cookies oder Nutzdaten protokollieren. Kein Caching.
6. Mit einem getrennten API-Client und zwei Browserfenstern Aufgaben, parallele Änderungen, Fassungskonflikte, Sitzungsentzug und Mindestbuild prüfen. Für den Entwurf MIT-154 im Testkonto unter **Sicherheit** widerrufen. Lese- und Schreibzugriffe auf den Arbeitsbereich müssen danach mit `412 CONSENT_REQUIRED` scheitern, die Geräteverwaltung muss erreichbar bleiben. Nur die Regel des Testprozesses ändern und den Prozess jeweils neu starten.

| Variable | Wert auf der isolierten Testmaschine |
| --- | --- |
| `MITTE_PROBE_DOMAIN` | Hostname mit Präfix `iphone-test.`, ohne Protokoll und Pfad |
| `MITTE_PROBE_SOCKET`, `MITTE_PROBE_PORT` | Absoluter lokaler Unix-Socket-Ordner und Port des Prüfclusters |
| `MITTE_PROBE_PUBLIC`, `MITTE_PROBE_SECRET` | Nur aus der lokalen Supabase-Instanz, niemals in Git oder der App |
| `MITTE_PROBE_WEITERLEITUNG` | Eigenes zufälliges Geheimnis ab 32 Zeichen, nur für Proxy und Prüfdienst |
| `MITTE_PROBE_VIDEO_URL`, `MITTE_PROBE_VIDEO_KEY`, `MITTE_PROBE_VIDEO_SECRET` | Optional für ein eigenes LiveKit-Testprojekt mit einer Adresse nach dem Muster `wss://iphone-test-beispiel.livekit.cloud`. Keine Aufzeichnung aktivieren. |
| `MITTE_PROBE_IOS` | JSON mit `minimumBuild`, `latestBuild`, `latestVersion` und einer `updateUrl` im Format `https://testflight.apple.com/join/TestTest`. Diese Regel gilt nur für den privaten Dienst. |

Die automatische Prüfung `node --test tests/iphone-test-service.test.mjs` verwendet simulierte Dienstabhängigkeiten und einen Loopback-Port. Die simulierte Anmeldung und Dateiprüfung niemals nach außen freigeben. TLS und Supabase am Prüfstand gesondert prüfen. Der [Apple-Rücksprung und die Anmeldung am signierten Gerät](iphone-access.md#voraussetzungen-für-den-live-zugang) bleiben außerhalb dieses Prüfstands zu prüfen.
