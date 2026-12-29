# MITTE OS auf dem iPhone

Prüfstand für Mitglieder ab iOS 18. SwiftUI verwendet pro Tab einen eigenen Navigationsstapel. Unter iOS 26 übernimmt die Systemleiste Liquid Glass. Die gepunktete Wortmarke, das Morgenlicht und die Illustrationen stammen aus der MITTE-Gestaltung. Navigation, Statussymbole und Eingaben verwenden native Bedienelemente.

## In Xcode prüfen

1. `Mitte.xcodeproj` mit Xcode 26 oder neuer auf dem Mac öffnen. Das gemeinsame Scheme heißt **Mitte**. Swift Package Manager löst das offiziell veröffentlichte LiveKit-SDK 2.21.0 mit seinen Abhängigkeiten auf. Dafür ist beim ersten Build ein Internetzugang nötig.
2. Einen iPhone-Simulator wählen. Für **Run** und **Test** im Simulator werden weder ein Apple-Team noch Produktionsschlüssel benötigt. Beide Konfigurationen enthalten standardmäßig `MITTE_NETZ=NEIN`.
3. **Testdaten ausprobieren** öffnen. Kim sieht ihre offenen Aufgaben, den nächsten Termin und neue Hinweise. Im Tab **Aufgaben** bei MIT-108 „Beispiele ergänzen“ von „Offen“ auf „In Arbeit“ wechseln. Bei MIT-105 zuerst eine Person auswählen. Auf Start die Ausrichtung von MIT-16, MIT-108 und MIT-1008 auch bei großer Schrift prüfen.
4. Über das Profilbild oder vom linken Rand aus das Menü öffnen. Unter **Update simulieren** erst die Empfehlung ausblenden, dann das Pflichtupdate wählen. Die Sperre muss alle Arbeitsansichten verdrängen. **Update simulieren** kehrt zum unterstützten Stand zurück. **Testdaten verlassen** verwirft alle Änderungen.
5. Mit **Product → Test** die Unit- und UI-Tests starten. Der Startparameter `-Beispieldaten` überspringt in Debug nur die Auswahl. `-NurTestdaten` sperrt den Dienstzugang in UI-Tests.

Im Hauptverzeichnis lassen sich dieselben Prüfungen starten. Den Simulatornamen durch einen lokal vorhandenen Namen ersetzen.

```sh
node --test tests/ios-vertrag.test.mjs tests/iphone-pruefdienst.test.mjs
xcrun simctl list devices available
xcodebuild -project apps/ios/Mitte.xcodeproj -scheme Mitte \
  -destination 'platform=iOS Simulator,name=iPhone 17' \
  -configuration Debug -parallel-testing-enabled NO MITTE_NETZ=NEIN test
```

Der [Workflow](../../.github/workflows/iphone.yml) wählt einen verfügbaren iOS-26-Simulator. Er baut und testet ohne Veröffentlichung. Die [OpenAPI-Datei](../../dokumentation/api/ios-v1.yaml) verwendet die JSON-Schreibweise von YAML 1.2. Nach Änderungen erzeugt `node apps/ios/werkzeuge/client.mjs` den Swift-Anfragecode neu. Mit `--pruefen` wird nur verglichen. Pfade, Methoden, Anmeldung, Nutzdatenpflicht und Wiederholungsschlüssel werden generiert. Für die fachlichen Inhalte verwenden die Ansichten einen gemeinsamen JSON-Typ. Der Server validiert jedes Kommando.

## Datenwahl in einer internen Version

| Einstellung beim Bau | Auswahl nach dem Start ohne Sitzung |
| --- | --- |
| `MITTE_NETZ=NEIN` | Nur lokale Testdaten. Kein Netzwerkzugang zum Dienst. |
| `MITTE_NETZ=JA`, `MITTE_DIENST=iphone-test.example.org` | Lokale Testdaten oder Anmeldung am eigenen Prüfstand. Den Beispielhost durch den genehmigten Testhost mit Präfix `iphone-test.` ersetzen. |
| `MITTE_NETZ=JA`, `MITTE_DIENST=mitte.de` | Lokale Testdaten oder ausdrücklich bestätigte Anmeldung mit Live-Daten. Erst nach Freigabe und Aktivierung des Dienstes verwenden. |

Die lokale Auswahl arbeitet im Speicher. Die Startdaten enthalten erfundene Namen und relative Zeiten. Externe Links in Beiträgen und Videogespräche sind dabei deaktiviert. Die Testsuche arbeitet lokal mit Text und Aufgabennummern. Der Dienst verwendet die Wortformen der Websuche. Datei- und Kalenderexporte können das Gerät nach einer bewussten Freigabe verlassen. Nur erfundene Dateien verwenden.

Der aktive Host steht im signierten Build. Die App akzeptiert keine frei eingebbaren Server. Pro Build gibt es neben den lokalen Beispielen höchstens ein Netzwerkziel. Das verhindert, dass Testinhalte nach einem Netzfehler bei echten Mitgliedern landen. Wer im Netzwerkmodus bereits angemeldet ist, kehrt nach Versions- und Sitzungsprüfung zum selben Konto zurück. Über **Abmelden** geht es zur Auswahl. Die App verwirft dabei Navigation, Texte und den lokalen Zugang. Der Testmodus greift weder auf Tokens noch auf gespeicherte Serverinhalte zu.

## Aufbau und Prüfumfang

| Paket | Einstieg zum Prüfen |
| --- | --- |
| 01 | [Vertrag](../../dokumentation/api/ios-v1.yaml), [Generator](werkzeuge/client.mjs), [Vertragstests](../../tests/ios-vertrag.test.mjs) |
| 02 | [App und Tabs](Mitte/MitteApp.swift), [Seitenmenü](Mitte/Seitenmenue.swift), [Testbereich](Mitte/Testbereich.swift), [Unit-Tests](MitteTests/), [UI-Tests](MitteUITests/) |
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

## Interner TestFlight-Build mit lokalen Testdaten

Der [Simulator- und Archivtest](../../.github/workflows/iphone.yml) braucht keinen Apple-Zugang. Er prüft im Release-Archiv für echte iPhones die Bundle-ID, die Plattform, die eingebauten Testdaten und die beiden Einstellungen `MITTE_NETZ=NEIN` und `MITTE_DIENST=testdaten.invalid`. Das Archiv dient nur der Prüfung und wird danach verworfen.

Für den [internen Upload](werkzeuge/testflight.py) die registrierte Bundle-ID der App unter **App Store Connect → App-Informationen** und die Team-ID unter **Apple Developer → Mitgliedschaft** prüfen. In TestFlight die automatische Verteilung an andere Gruppen vor dem Upload prüfen. Zum Ausprobieren genügt eine interne Gruppe mit dem eigenen Apple-Konto. Die Testversion braucht keine Domainzuordnung und keinen Server.

### Auf einem Mac mit Xcode 26

In Xcode den Apple-Account des Entwicklerteams mit Zugriff auf die App und die automatische Signierung einrichten. Im Repository die beiden Platzhalter durch die bestätigten Kennungen ersetzen. Der erste Befehl erzeugt ausschließlich ein Prüfarchiv. Der zweite signiert ein neues Release-Archiv, prüft es erneut und lädt es zu Apple hoch.

```sh
python3 apps/ios/werkzeuge/testflight.py pruefen
APPLE_TEAM_ID=TEAMKENNUNG APPLE_BUNDLE_ID=BUNDLEKENNUNG python3 apps/ios/werkzeuge/testflight.py hochladen
```

### Über GitHub Actions

1. In GitHub unter **Settings → Environments** die Umgebung `testflight-intern` anlegen. Unter **Deployment branches and tags** ausschließlich Tags nach dem Muster `testflight-intern-*` erlauben. Die verantwortliche Person als **Required reviewer** eintragen. Vor der Bestätigung den ausgewählten Commit und den Workflow prüfen.
2. Unter **App Store Connect → Benutzer und Zugriff → Integrationen → App Store Connect API** einen eigenen Teamschlüssel mit den erforderlichen Rechten für Signierung und Upload verwenden. Zugriff auf Zertifikate, Kennungen und Profile sowie die automatische Verteilungssignatur im Entwicklerteam prüfen. Die einmalig herunterladbare Datei sicher verwahren.
3. In der GitHub-Umgebung die vier **Environment variables** `APPLE_TEAM_ID`, `APPLE_BUNDLE_ID`, `ASC_KEY_ID` und `ASC_ISSUER_ID` setzen. Den vollständigen Text aus der `.p8`-Datei ausschließlich als **Environment secret** `ASC_PRIVATE_KEY` hinterlegen. Zugangsdaten gehören weder in Git noch in Nachrichten oder Screenshots.
4. Nach erfolgreichen iPhone-Prüfungen kann der Inhaber des Repositorys mit einem neuen, leichten Tag `testflight-intern-<vollständiger Commit-Hash>` auf dem aktuellen Stand von `ios-app` den [TestFlight-Workflow](../../.github/workflows/testflight.yml) starten. Der Upload wartet bei eingerichteter Umgebung auf die Freigabe. Ein Branch-Push oder Pull Request lädt nichts hoch.

Beide Uploadwege nutzen Apples Option `testFlightInternalTestingOnly`. Xcode verwaltet die Buildnummer. Nach dem Upload die Verarbeitung in App Store Connect abwarten, gegebenenfalls die Exportfragen zur Verschlüsselung einschließlich eingebundener Bibliotheken beantworten und den Build nur der vorgesehenen internen Gruppe zuweisen. Auf dem iPhone in TestFlight installieren und **Testdaten ausprobieren** wählen.

## Vor einem TestFlight-Build mit Serverzugang

- Die [Zugangsregeln](../../dokumentation/iphone-zugang.md), die [Fach-API](../../dokumentation/iphone-daten.md) und die [Anleitung für den isolierten Dienst](../../dokumentation/iphone-pruefdienst.md) prüfen. Die gemeinsam genutzte Staging-Datenbank ist für diese Tests ausgeschlossen.
- Im Apple-Entwicklerkonto die tatsächliche Kennung prüfen. Vorgeschlagen ist `de.mitte.os.iphone`. Team, App-Store-Connect-Eintrag und Associated Domains für `applinks` und `webcredentials` einrichten. Für den geprüften Host die Apple-Zuordnungsdatei mit dem tatsächlichen App-Identifier bereitstellen. Auf mitte.de ist `MITTE_IOS_KENNUNG` zusätzlich zur bestehenden Mac-Kennung erforderlich.
- Beim ersten Archiv Marketingversion und fortlaufende ganzzahlige Buildnummer im App-Target festlegen. Das Projekt beginnt bei 1.0.0 und Build 1. Alte und neue App gegen denselben isolierten Dienst prüfen. Mindestbuild erst nach nachgewiesener Verfügbarkeit und eigener Freigabe erhöhen.
- Kleine und große iPhones im hellen und dunklen Modus prüfen. VoiceOver, große Schrift, reduzierte Transparenz, weniger Bewegung, Zurückgeste, Entwürfe, Medienzugriff und den App-Umschalter einschließen. Zusätzlich Passkey, zweiten Faktor, Entzug im Web, Rücksprung, Schlüsselbund, abgebrochene Verbindung, zwei angemeldete Geräte und unberechtigten Videozutritt prüfen.
- LiveKit fordert Kamera und Mikrofon erst beim Einschalten an. Anrufe werden nur im aktiven Arbeitsbereich signalisiert. Zwei physische Geräte, Aufnahmehinweis, Tonwechsel und Abbruch beim Wechsel in den Hintergrund prüfen.
- Vor externer Verteilung Datenflüsse, Datenschutzangaben, Melden und Blockieren, Kontolöschung, Berechtigungstexte, Paketversionen und Apple-Prüfkonto abnehmen. Verwaltung, Bewerbungen und MCP-Verbindungen verbleiben im Web. Push bei geschlossener App und Offline-Synchronisation sind ausgenommen.

Ein lokaler Quellstand, ein TestFlight-Upload und eine Veröffentlichung im App Store sind drei getrennte Schritte. Der interne Uploadweg unterstützt ausschließlich lokale Testdaten.
