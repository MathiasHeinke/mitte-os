# MIT-16 · Mit KI an einer Aufgabe arbeiten

Der lokale KI-Start öffnet dieselbe Desktop-App, die du aus MITTE OS kennst. Die KI arbeitet am Quelltext dieses Checkouts. Sie kann eine Rückfrage stellen, widersprechen oder eine echte Änderung vorschlagen. Sie veröffentlicht nichts. Der Arbeitsbereich ist **nicht** das Konto auf mitte.de.

## Was wir für MIT-16 ausprobieren

Die [gemeinsamen Vorschläge](vorschlaege.md) sind direkt an der Aufgabe zu finden. Lass das vorhandene Profilbild zusammen mit dem Namen im geöffneten Menü anzeigen. Du kannst einen eigenen Text schreiben oder in der lokalen App mit deiner KI arbeiten. Das Ergebnis ist vor dem Teilen privat. Die geteilte Git-Fassung lässt sich in MITTE ausprobieren und kommentieren. Der [frühere lokale Versuch](parallel.md) ist für vorhandene Testdaten weiter erreichbar, aber kein zweiter gemeinsamer Verlauf.

**Kosten:** Das einstellbare Limit zählt Aufrufe, keine Euro. Die verwendeten Geräte und Abos gehören den Teilnehmenden. Für einen gemeinsamen Betrieb fehlen insbesondere ein finanziertes Monatsbudget, eine Ausgabenübersicht und ein automatischer Stopp an der Kostengrenze (MIT-90). Der lokale Test schaltet auf mitte.de keine KI-Funktion frei.

## Start

Du brauchst Node.js ab 24, Git, Google Chrome für die Bildprobe und mindestens ein unterstütztes Modell. Getestet ist die Entwicklungsversion auf macOS. Aus dem Projektordner:

```sh
git submodule update --init
npm ci
npm ci --prefix apps/desktop
npm run mitte:ki
```

Fehlt bei einer Installation ohne Paketskripte das Electron-Programm, führe im Ordner `apps/desktop` einmal `./node_modules/.bin/install-electron` aus. Für das Gerätemodell von Apple werden zusätzlich `swiftc`, die Foundation Models und ein verfügbares Sprachmodell benötigt.

Beim ersten Start legt die App ein lokales Projekt, die Aufgabe **MIT-16** und zwei Testprofile an. Es gibt keine vorbereiteten Antworten oder Patches. Weitere Aufgaben kannst du ganz normal unter **Aufgaben** erstellen. Rechts oben steht, welches lokale Profil gerade arbeitet. Beende die App mit ⌘Q; das Schließen des Fensters allein blendet sie auf dem Mac aus.

## Eine Änderung ausprobieren

1. Öffne **Vorschlag machen → Mit KI entwerfen**. Wähle Modell und Ansicht, etwa **Kontomenü**. Bei einem früheren Entwurf kannst du ihn öffnen oder neu ansetzen. Für die private Arbeit an einer geteilten Fassung wähle dort **Eigene Variante** oder **Weiterbearbeiten**. Mit **Als Vorschlag teilen** erscheint die Fassung nach deiner Bestätigung bei den Beteiligten. Die optionale technische Gegenprüfung ist von dieser fachlichen Auswahl getrennt.
2. **Entwurf erstellen** leitet die Aufgabe lokal weiter. Bei einem Abo zeigt **Eingabe prüfen** erst Anbieter, Inhalt, Quelltextdateien und die vollständige Eingabe. Erst der zweite Klick sendet sie an den Anbieter. Auch **Gegenprüfen** ist ein eigener, bewusster Lauf.
3. Bei einem Einwand: präzisiere oder begründe deinen Wunsch. Bei einem Entwurf: vergleiche **Vorher** mit **Nachher**, am **Desktop** und auf dem **Handy**. Ein Klick öffnet das Bild in Originalgröße. **Quelltext** zeigt den Unterschied zum Ausgangsstand. Du kannst einen unbestätigten Entwurf kopieren.
4. Über **Nachbessern** arbeitest du am letzten Entwurf weiter. Der Prüfer erhält Aufgabe, Arbeitsziel, Gesamtänderung und passende Quelltextstellen, nicht den Dialog mit dem Autorenmodell. Prüfen kann nur eine Modellfamilie, die an keiner Fassung dieses Entwurfs mitgeschrieben hat. Erst danach kann das erste Profil die Fassung bestätigen und als `.patch` speichern. Das ist keine Merge- oder Releasefreigabe.
5. Mit **Anhalten** brichst du den laufenden Versuch ab. Bestehende Fassungen bleiben erhalten. Ein neuer Versuch beginnt nur per Klick. Nach einer Rückfrage beim Nachbessern kannst du auch die bisherige Fassung behalten. **Verlauf** zeigt bisherige Schritte und das einstellbare Limit. Auch abgebrochene Läufe zählen. Eine frühere Fassung muss nach dem Wiederherstellen neu geprüft werden.

Ein zweiter Versuch ohne Profilbezug: Lege eine Aufgabe an, die die Überschrift „Hier wird Unterstützung gesucht“ in einer einzelnen Aufgabe persönlicher formulieren soll. Wähle **Aufgabe** als Ansicht. Bitte anschließend um eine kürzere Formulierung.

## Frühere Teststände

Der ältere Ablauf für die Übergabe am selben Gerät und die lokale Testgruppe ist über `npm run mitte:ki -- --vorab` (im lokalen Browser `?ki=1`) erreichbar. Der reguläre Start zeigt stattdessen **Vorschläge**. Private Git-Entwürfe bleiben im lokalen Verzeichnis. Ein zweites lokales Testprofil erhält niemals das Abo des ersten. [Lokale Vorabstände](parallel.md).

## Welche Modelle?

| Weg | Einsatz | Voraussetzung |
| --- | --- | --- |
| Qwen über llama.cpp oder MLX | Fragen, Entwurf und Gegenprüfung anderer Familien | Bereits laufender lokaler Dienst mit der passenden Modell-ID |
| Apple Intelligence | Kurze Fragen zum Inhalt, keine Codeprüfung | Verfügbares Gerätemodell |
| Gemini Neon High | Fragen, Entwurf, Gegenprüfung | `agy` mit Google-Abo und Kontingent |
| GPT-6.3 Astra oder GPT-6.2 Sol | Fragen, Entwurf, Gegenprüfung | `codex` mit ChatGPT-Anmeldung |

Die Liste prüft lokale Programme und Modellkennungen. Kein Abo wird beim Öffnen aufgerufen. Das Apple-Hilfsprogramm wird erst auf Anfrage gebaut. Die eigentliche Anmeldung prüft der Dienst vor dem jeweiligen Abo-Lauf. Ein angebotenes Programm kann trotzdem abgemeldet oder ausgelastet sein. **Modelle neu prüfen** aktualisiert die Liste. Es gibt keinen Wechsel auf einen anderen Anbieter, API-Key oder Abrechnungsweg. Die Grenzen der jeweiligen Abos gelten weiter.

Die erlaubten lokalen Dienste und Modell-IDs stehen in [modelle.mjs](../apps/ki/modelle.mjs). Die beiden Loopback-Anschlüsse 8091 und 8093 sind für lokale Inferenz bestimmt. Keine weiterleitenden Dienste dort betreiben. Ein kaltes oder belegtes Modell kann die Anfrage ablehnen. MITTE startet und beendet diese Dienste nicht selbst.

## Kontext und Grenzen

- **KI fragen** ist auch an Diskussionen, Entscheidungen, Projekten, Artikeln und Feedback verfügbar. Ein Klick auf eine Antwort veröffentlicht sie nicht. Es gibt keinen Zugriff auf Direktnachrichten. Kommentare zu einem Eintrag sind optional; die Auswahl gilt beim Weiterarbeiten für die ganze Fassung.
- Nur Testdaten verwenden. Bei einem Abo verlassen die ausgewählten Texte und Quelltextausschnitte den Rechner. Auch ein externer Dienst mit Abo ist kein EU-Selbstbetrieb. Für ausschließlich lokale Nutzung nur lokale Modelle wählen. Ein Entwurf lässt sich auch ohne zweite Modellfamilie zur manuellen Prüfung kopieren.
- Die Daten liegen getrennt vom Standardbetrieb unter `daten/auftragski/`, einschließlich Testanmeldungen, Arbeitsständen, Verlauf, Modellantworten und Bildproben. Nicht weitergeben. `npm start`, Staging und die gepackte App aktivieren diese Erweiterung nicht.
- Der vorhandene [MCP-Server](../apps/mcp/README.md) stellt Vorschläge nur nach gesonderter Freigabe bereit. Er kann keinen privaten Entwurf, Chat oder lokalen KI-Lauf öffnen.
- Das Modell darf nur ausgewählte Zeilen der unterstützten JS- und CSS-Dateien vorschlagen. Keine API-, Datenbank- oder Paketänderungen. Ein geänderter Ausgangsstand erfordert einen neuen Ansatz. Die App prüft Syntax und `git apply --check`. Für die Bildprobe laufen die Vorlagen mit Beispieldaten in QuickJS/WASM ohne Host-Funktionen. Ein separater, netzloser Browser erhält bereinigtes HTML, kein ausführbares JavaScript. Die App erhält nur Bilder. Das ersetzt keine Funktionsprüfung.
- Für eine Übernahme den Patch und die tatsächlichen Abläufe separat prüfen. Erst danach gehört eine Änderung in einen eigenen Branch und ggf. in einen Pull Request gegen `staging`.

`npm test` prüft u. a. Konflikte, Sitzungen, abgelehnte Aufträge, Widerruf und Neustart. `npm run test:ki` prüft die Oberfläche in zwei Browserprofilen mit reproduzierbaren Modellantworten, ohne ein Abo zu belasten.
