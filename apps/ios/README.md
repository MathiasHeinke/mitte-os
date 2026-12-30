# MITTE OS auf dem iPhone

Die native SwiftUI-App für Mitglieder ab iOS 18 verwendet das helle Morgenlicht, fünf wählbare App-Symbole und ab iOS 26 die Systemleiste mit Liquid Glass. Auf breiten Bildschirmen stehen Liste und Details nebeneinander.

**Release 1.0.0, Projektbuild 2** verwendet ausschließlich `https://mitte.de` mit `MITTE_NETZ=JA`. Die App enthält keine Testdaten und akzeptiert keinen anderen Server. **Bei MITTE anmelden** startet nach der Versionsprüfung die Systemanmeldung. Nach der Gerätefreigabe prüft die App den Zugang zum Arbeitsbereich. Gespeicherte Sitzungen prüft sie beim Start erneut. Bei fehlender Verbindung bleiben die Inhalte während der Anmeldeprüfung gesperrt. **Abmelden** entfernt auch lokale Entwürfe.

**Einwilligung im Web (Entwurf MIT-154).** Die Gerätefreigabe bleibt unabhängig von der [persönlichen Einwilligung](../../dokumentation/iphone-daten.md). Fehlt die aktuelle Einwilligung oder wurde sie widerrufen, sperrt die App den Arbeitsbereich bei der nächsten Antwort mit `412 CONSENT_REQUIRED`. Bereits geladene Inhalte werden ausgeblendet. In MITTE OS im Browser kannst du die Einwilligung erteilen oder unter **Sicherheit** widerrufen. Auf dem iPhone bleiben **Erneut prüfen** und **Abmelden** verfügbar. Bei der Rückkehr aus dem Hintergrund prüft die App den Zugang erneut.

## Lokal prüfen

1. `Mitte.xcodeproj` mit Xcode 26 oder neuer auf dem Mac öffnen. Das Scheme heißt **Mitte**. Swift Package Manager benötigt für den ersten Abruf des LiveKit-SDK 2.21.0 und seiner Abhängigkeiten Internetzugang.
2. Einen iPhone-Simulator wählen. In Debug ist `MITTE_NETZ=NEIN` voreingestellt. Die Anmeldung bleibt deaktiviert. Einstellungen und Symbolvorschau sind zugänglich.
3. **Product → Test** prüft unter anderem Rücksprung, Sitzungsentzug, Pflichtupdate und Wiederholung mit simulierten Antworten im Testziel. Die UI-Tests starten mit `-OhneNetz` und prüfen den Einstieg, die Symbolauswahl und große Schrift.

Im Hauptverzeichnis lassen sich die Prüfungen auch einzeln starten. Den Simulatornamen durch ein vorhandenes Gerät ersetzen.

```sh
node --test tests/ios-vertrag.test.mjs tests/iphone-pruefdienst.test.mjs
xcrun simctl list devices available
xcodebuild -project apps/ios/Mitte.xcodeproj -scheme Mitte \
  -destination 'platform=iOS Simulator,name=iPhone 17' \
  -configuration Debug -parallel-testing-enabled NO MITTE_NETZ=NEIN test
```

Der [Workflow](../../.github/workflows/iphone.yml) bevorzugt einen verfügbaren iPhone-Duo-Simulator und wählt sonst ein iPhone mit iOS 26. Er baut und testet ohne Veröffentlichung. Die [OpenAPI-Datei](../../dokumentation/api/ios-v1.yaml) verwendet die JSON-Schreibweise von YAML 1.2. Nach Änderungen erzeugt `node apps/ios/werkzeuge/client.mjs` den Swift-Anfragecode neu. Mit `--pruefen` wird nur verglichen. Pfade, Methoden, Anmeldung, Nutzdatenpflicht und Wiederholungsschlüssel werden generiert. Für die fachlichen Inhalte verwenden die Ansichten einen gemeinsamen JSON-Typ. Der Server validiert jedes Kommando.

## Aufbau und Prüfumfang

| Paket | Einstieg zum Prüfen |
| --- | --- |
| 01 | [Vertrag](../../dokumentation/api/ios-v1.yaml), [Generator](werkzeuge/client.mjs), [Vertragstests](../../tests/ios-vertrag.test.mjs) |
| 02 | [App und Tabs](Mitte/MitteApp.swift), [Seitenmenü](Mitte/Seitenmenue.swift), [Dienstziel](Mitte/Dienstziel.swift), [Unit-Tests](MitteTests/), [UI-Tests](MitteUITests/) |
| 03 | [Mindestbuild und gesperrte Sitzung](Mitte/MitteModell.swift), [Serverprüfung](../staging/mobil.mjs) |
| 04 | [Weiterleitung](../staging/weiterleitung.mjs), [Apple-Zuordnung](../macos/zuordnung.mjs), [Test beider Weiterleitungen](../../tests/iphone-weiterleitung.mjs) und eigener Änderungssatz in mitte.de |
| 05 | [Systemanmeldung und Keychain](Mitte/Anmeldung.swift), [Verbindung](Mitte/Verbindung.swift), [Sitzungsdienst](../staging/mobil-zugang.mjs) |
| 06 | [Start und Hinweise](Mitte/Bereiche/Startseite.swift), [Lesezugriffe](../staging/mobil-lesen.mjs) |
| 07 | [Aufgaben](Mitte/Bereiche/Aufgaben.swift), [Schreiben und Wiederholungen](../staging/mobil-schreiben.mjs) |
| 08 | [Browser und App-Protokoll](../../tests/iphone-browser.mjs), [Rückfalltest](../../tests/iphone-rueckfall.mjs), [privater Prüfdienst](../staging/iphone-pruefdienst.mjs) |
| 09 | [Diskussionen](Mitte/Bereiche/Diskussionen.swift), [Editor](Mitte/Bereiche/Editor.swift), [Medien](Mitte/Bereiche/Medien.swift) |
| 10 | [Aufgaben, Roadmap und Mithelfen](Mitte/Bereiche/Aufgaben.swift), [Suche](Mitte/Bereiche/Verzeichnis.swift) |
| 11 | [Nachrichten](Mitte/Bereiche/Nachrichten.swift), [Mitglieder und Verzeichnisse](Mitte/Bereiche/Verzeichnis.swift) |
| 12 | [Termine und Kalender](Mitte/Bereiche/Termine.swift), [Abstimmungen](Mitte/Bereiche/Diskussionen.swift), [Video](Mitte/Bereiche/Video.swift), Projekte, Teams, Entscheidungen und Dokumentation im Verzeichnis |

## Voraussetzungen für eine Anmeldung

- Der [Mobilzugang](../../dokumentation/iphone-zugang.md) braucht die freigegebenen Migrationen 011 und 012, den Dienst mit `MITTE_IOS`, die Weiterleitung der Website und die Apple-Zuordnung für `mitte.de`. Der bisherige Webzugang allein genügt nicht.
- Die Bundle-ID lautet `de.mitte.os.iphone`, die App-Store-ID `6853816223`. Im Apple-Team Associated Domains aktivieren. Am signierten Build `applinks:mitte.de` und `webcredentials:mitte.de` sowie den HTTPS-Rücksprung auf dem Gerät prüfen.
- Der [private Prüfdienst](../../dokumentation/iphone-pruefdienst.md) dient isolierten API-Tests. Der Release-Build kann ihn nicht auswählen. Auch Staging enthält echte Daten.

## Interner TestFlight-Build

Der [iPhone-Workflow](../../.github/workflows/iphone.yml) prüft Simulator und unsigniertes Release-Archiv ohne Upload. Lokal prüft `python3 apps/ios/werkzeuge/testflight.py pruefen` unter anderem Kennung, Buildnummer, Ziel, Symbole, Darstellung und das Fehlen der früheren Testdateien.

**Die getrennte interne TestFlight-Steuerung muss vor dem nächsten Upload auf den Build mit Anmeldung umgestellt werden.** Die bisherigen Prüfungen für lokale Testdaten passen nicht mehr. Vor einer gesonderten Uploadfreigabe den geprüften Commit, Signierungsrechte, Exportangaben und die automatische Verteilung an interne Gruppen prüfen.

Das [Uploadwerkzeug](werkzeuge/testflight.py) verwendet für `hochladen` die Variablen `APPLE_TEAM_ID`, `APPLE_BUNDLE_ID` und automatische Signierung. Lokal kann Xcode das eingerichtete Teamkonto verwenden. In CI sind zusätzlich `ASC_KEY_ID`, `ASC_ISSUER_ID` und das Geheimnis `ASC_PRIVATE_KEY` nötig. Vor dem lokalen Export prüft das Werkzeug die signierte App-Kennung und die beiden Domainrechte. Der Export ist auf interne Tests begrenzt. Xcode darf die Buildnummer ändern. Nach der Verarbeitung die tatsächliche Nummer in App Store Connect mit der Serverregel abgleichen. Backendfreigabe, TestFlight-Verteilung und App-Store-Veröffentlichung erfolgen getrennt.

## Noch auf Geräten und vor Veröffentlichung prüfen

- Auf kleinen und großen iPhones VoiceOver, Schriftgröße, Zurückgeste, Sichtschutz im App-Umschalter, Passkey, zweiten Faktor, Schlüsselbund, Entzug im Web und Verbindungsabbruch prüfen.
- LiveKit mit zwei Geräten prüfen, einschließlich Kamera, Ton, Aufnahmehinweis, unberechtigtem Beitritt und Wechsel in den Hintergrund. Anrufe werden nur im aktiven Arbeitsbereich signalisiert.
- Vor externer Verteilung Datenflüsse, Datenschutzangaben, Melden und Blockieren, Kontolöschung, Berechtigungstexte und Apple-Prüfkonto abnehmen. Verwaltung, Bewerbungen, Einwilligung zu politischen Meinungen und MCP-Verbindungen verbleiben im Web. Push bei geschlossener App und Offline-Synchronisation sind ausgenommen.
