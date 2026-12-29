# iPhone-Zugang für MITTE OS

Der Dienst liefert die iPhone-Routen nur mit konfiguriertem Anmeldedienst und gültiger iOS-Regel aus. Ohne `MITTE_IOS` bleiben sie geschlossen. Der gemeinsame Staging-Dienst ignoriert die Einstellung immer, weil er echte Konten und Inhalte nutzt.

## Lokal prüfen

Die [isolierte PostgreSQL-Testinstanz](staging.md#qualitätssicherung) starten. `MITTE_TEST_SOCKET` und gegebenenfalls `MITTE_TEST_PORT` für diese Instanz setzen. Die Tests legen eigene Datenbanken an, verwenden erfundene Konten und speichern Post und Dateien im Arbeitsspeicher. Für den Test beider Worker muss `MITTE_WEBSITE` auf den lokalen Website-Ordner mit den zugehörigen iPhone-Änderungen zeigen.

```sh
export MITTE_WEBSITE="$PWD/../mitte.de/website"
node --test tests/mobil-zugang.test.mjs tests/mobil-zugang.staging.mjs tests/mobil-daten.staging.mjs
node --test tests/iphone-weiterleitung.mjs
node tests/iphone-browser.mjs
```

Der Worker-Test ruft beide Weiterleitungen im selben Prozess auf und lenkt ihre Anfragen ausschließlich zum lokalen Dienst um. Der Browser-Test verwendet Chrome für Passwort, zweiten Faktor und ausdrückliche Gerätefreigabe. Danach prüft er das App-Protokoll über HTTP. Die im Browser erledigte Aufgabe bleibt auch bei verspäteter Wiederholung und veralteter App-Fassung erledigt. Die Sperre gilt sofort für Lese- und Schreibzugriffe und lässt sich zurücknehmen. Auf einem iPhone sind der HTTPS-Rücksprung, die Passkey-Anmeldung und die Speicherung im Schlüsselbund separat zu prüfen.

Für einen TestFlight-Test mit Server ist eine eigene HTTPS-Umgebung mit eigener Datenbank, eigenem Anmeldedienst, getrenntem Dateispeicher und abgefangener Post nötig. Nur erfundene Daten verwenden. Die lokale Prüfdatenbank und ihre simulierte Anmeldung dürfen nicht ins Netz gestellt werden. Beim Einrichten eines solchen Dienstes die öffentliche Herkunft für Passkeys und iPhone übereinstimmend setzen. Die Testregel akzeptiert nur ein TestFlight-Ziel im Format `https://testflight.apple.com/join/TestTest`. Es gibt hier keine bereitgestellte Testinstanz und keine automatische Umschaltung auf echte Daten.

## Geräte anmelden und abmelden

`GET /api/v1/auth/authorize` startet für den öffentlichen Client `mitte-ios` die Systemanmeldung mit PKCE S256, zufälligem `state` und der Buildnummer. Als Ziel ist ausschließlich `/api/v1/auth/callback` an der fest konfigurierten öffentlichen HTTPS-Herkunft zugelassen. Die Weiterleitung zum Browser erhält ein einmaliges Ticket für `/os/iphone/…`. Nach der Webanmeldung mit Passkey oder Passwort und zweitem Faktor bestätigt das Mitglied das angezeigte Konto. Das Formular ist an die Browsersitzung gebunden. Der Browser liefert nur den Code, Aussteller und State an die App zurück.

Die App muss Ziel, Aussteller und State prüfen. `POST /api/v1/auth/token` tauscht den höchstens 90 Sekunden gültigen Code und den PKCE-Nachweis gegen ein Zugriffstoken für 15 Minuten und ein Erneuerungstoken. Jeder erfolgreiche Austausch des Erneuerungstokens ersetzt beide Tokens und verlängert die Gerätesitzung auf 31 Tage. Parallel nötige Erneuerungen in der App zusammenfassen. Die erneute Verwendung eines alten Schlüssels beendet die betroffene Gerätesitzung und erfordert eine neue Freigabe. In der Datenbank bleiben nur Prüfsummen der Tokens.

Die App verwendet `Authorization: Bearer …`. Cookies, `X-Mitte-Profil` und MCP-Zugänge gewähren keinen Zugriff auf die mobilen Daten. Die Browserfreigabe behält den Herkunftsschutz. Die persönliche Geräteliste im Web und `GET /api/v1/auth/devices` erlauben, ein einzelnes iPhone zu erkennen. `POST /api/v1/auth/devices/{id}/revoke` beendet genau diese eigene Sitzung. Für das Abmelden per `POST /api/v1/auth/revoke` das Erneuerungstoken als `{"token":"…"}` übermitteln. Dieser Widerruf bleibt bei einer Updatesperre erreichbar. Im Client alle lokalen Kontodaten löschen.

## Mindestversion und Rücknahme

`GET /api/v1/app-config/ios` ist ohne Sitzung erreichbar. Die folgende `MITTE_IOS`-Regel ist ein Rechenbeispiel. Vor einer tatsächlichen Freigabe alle Werte und das Store-Ziel prüfen.

```json
{
  "minimumBuild": 120,
  "latestBuild": 140,
  "latestVersion": "1.4.0",
  "updateUrl": "https://apps.apple.com/de/app/id12345678"
}
```

Die positive Ganzzahl in `X-Mitte-Build` entspricht dem fortlaufenden `CFBundleVersion`. Ein fehlender oder fehlerhafter Wert führt bei geschützten Anfragen zu HTTP 400. Build 119 erhält HTTP 403 mit `{"code":"APP_UPDATE_REQUIRED","minimumBuild":120}`. Build 120 bis 139 darf weiterarbeiten und erhält einen optionalen Hinweis. Ab 140 entfällt der Hinweis. Der Header kann verändert werden und ersetzt keine Rechteprüfung.

1. Vor dem ersten Einschalten die [Freigabe für den gemeinsamen Datenbestand](freigabe.md) einholen, Sicherung und Wiederherstellung prüfen und die Migrationen 011 und 012 in Reihenfolge anwenden. Vorherigen und neuen Dienst mit der erweiterten isolierten Prüfdatenbank testen.
2. Nach Freigabe den kompatiblen Dienst und beide Weiterleitungen bereitstellen. Vor dem Aktivieren der Mobilrouten für jedes Paar aus Worker und Dienst ein eigenes zufälliges Geheimnis mit mindestens 32 Zeichen als `MITTE_WEITERLEITUNG` konfigurieren. Zuerst den Worker umstellen, dann den Dienst. Die iOS-Regel mit der vorherigen Mindestversion ausrollen. Zu Beginn beide Grenzen auf den ersten verfügbaren Build setzen. Für `https://mitte.de` sind ausschließlich App-Store-Ziele zulässig.
3. Alte und neue App vor jeder Anhebung testen. Verfügbarkeit im jeweiligen Land und auf den unterstützten Geräten prüfen. Zuerst die neueste Version bekannt geben. Die Mindestversion nur bei Bedarf und nach Freigabe anheben.
4. Eine fehlerhafte Grenze durch erneutes Ausrollen der vorherigen gültigen Einstellung zurücknehmen. Die Umgebungsvariable wird beim Dienststart gelesen. Ungültige Angaben verhindern den neuen Start, deshalb die letzte gültige Instanz bis zum erfolgreichen Funktionstest weiterlaufen lassen. Bei einer inkompatiblen Backendänderung zuerst die Kompatibilität wiederherstellen.
5. Um den Mobilzugang vollständig zu deaktivieren, `MITTE_IOS` entfernen und den Dienst neu starten. Die zusätzlichen Tabellen bleiben erhalten. Bestehende Sitzungen laufen weiter ab und können im Web widerrufen werden. Vor einer Wiederaktivierung betroffene Sitzungen und die unterstützten Builds prüfen.
