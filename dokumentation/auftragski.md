# MIT-16 · Mit KI an einer Aufgabe arbeiten

Der lokale KI-Start öffnet dieselbe Desktop-App, die du aus MITTE OS kennst. Die KI arbeitet am Quelltext dieses Checkouts. Sie kann eine Rückfrage stellen, widersprechen oder eine echte Änderung vorschlagen. Sie veröffentlicht nichts. Der Arbeitsbereich ist **nicht** das Konto auf mitte.de.

## Was wir für MIT-16 ausprobieren

Im geöffneten Kontomenü soll über „Mein Profil“ ein Bild mit Namen stehen. Eine Person beschreibt den Wunsch, eine zweite prüft die schmale Vorschau und bessert bei Bedarf nach. Beim [parallelen Versuch](parallel.md) bearbeiten beide dieselbe Aufgabe mit eigenen Sitzungen. Sie teilen eine konkrete Fassung, nicht das Konto oder den privaten Chat. Die lokale Übergabe eines laufenden Auftrags ist ein separater Versuch.

MITTE verwaltet Auftrag, Rechte, Fassungen und die begründete Auswahl. Für das Modell, die isolierte Arbeitskopie und die Bildprobe nutzen wir vorhandene Werkzeuge. Die Bildprobe ist noch kein interaktiver Browserlink. Ein gemeinsamer Cloud-Dienst, das Pausieren eines fremden Agenten über Gerätegrenzen hinweg und die Zuordnung einer späteren Codeübernahme zu einem Merge sind nicht Bestandteil dieses Tests.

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

1. Öffne **Mit KI umsetzen**. Wähle das Modell und den Bereich der Oberfläche, etwa **Kontomenü**. Ein zusätzlicher Hinweis ist optional.
2. **Entwurf erstellen** leitet die Aufgabe lokal weiter. Bei einem Abo zeigt **Eingabe prüfen** erst Anbieter, Inhalt, Quelltextdateien und die vollständige Eingabe. Erst der zweite Klick sendet sie an den Anbieter. Auch **Gegenprüfen** ist ein eigener, bewusster Lauf.
3. Bei einem Einwand: präzisiere oder begründe deinen Wunsch. Bei einem Entwurf: vergleiche **Vorher** mit **Nachher**, am **Desktop** und auf dem **Handy**. Ein Klick öffnet das Bild in Originalgröße. **Quelltext** zeigt den Unterschied zum Ausgangsstand. Du kannst einen unbestätigten Entwurf kopieren.
4. Über **Nachbessern** arbeitest du am letzten Entwurf weiter. Der Prüfer erhält Aufgabe, Arbeitsziel, Gesamtänderung und passende Quelltextstellen, nicht den Dialog mit dem Autorenmodell. Prüfen kann nur eine Modellfamilie, die an keiner Fassung dieses Entwurfs mitgeschrieben hat. Erst danach kann das erste Profil die Fassung bestätigen und als `.patch` speichern. Das ist keine Merge- oder Releasefreigabe.
5. Mit **Anhalten** brichst du den laufenden Versuch ab. Bestehende Fassungen bleiben erhalten. Ein neuer Versuch beginnt nur per Klick. Nach einer Rückfrage beim Nachbessern kannst du auch die bisherige Fassung behalten. **Verlauf** zeigt bisherige Schritte und das einstellbare Limit. Auch abgebrochene Läufe zählen. Eine frühere Fassung muss nach dem Wiederherstellen neu geprüft werden.

Ein zweiter Versuch ohne Profilbezug: Lege eine Aufgabe an, die die Überschrift „Hier wird Unterstützung gesucht“ in einer einzelnen Aufgabe persönlicher formulieren soll. Wähle **Aufgabe** als Ansicht. Bitte anschließend um eine kürzere Formulierung.

## Parallel oder nacheinander?

Bei **Parallel arbeiten** verwendet jedes Mitglied eine eigene Arbeitskopie und das auf seinem Gerät angemeldete Codex-Konto. Die Entwürfe sind zunächst privat. [Mitglieder einladen, Fassungen vergleichen und auswählen](parallel.md).

## Zu zweit nacheinander

Öffne **Zusammenarbeiten**, teile den Entwurf und biete die Bearbeitung an. Öffne über **Fenster → Zweites Testprofil öffnen** das andere Profil an derselben Aufgabe. Alternativ starten mit `npm run mitte:ki -- --zu-zweit`. Mit **Übernehmen** kann das andere Profil den Auftrag weiterbearbeiten. Danach gibt es die Bearbeitung zurück. Nach einer Unterbrechung kann das andere Profil die letzte abgeschickte Anweisung bewusst übernehmen. Nicht abgeschickte Eingaben bleiben im jeweiligen Fenster. Das erste Profil kann den Zugriff wieder beenden.

Beide Fenster haben getrennte MITTE-Sitzungen. Das zweite Profil kann nur lokale Modelle einsetzen. Eigene Fragen und Abos werden nicht geteilt. Das ist ein Test auf einem Rechner, keine Anmeldung eines zweiten Menschen über das Internet. Die lokalen Profile sind keine Sicherheitsgrenze zwischen Personen mit Zugriff auf dasselbe Betriebssystemkonto.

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
- Die Leseansicht wird mit dem vorhandenen [MCP-Modul](../apps/mcp/darstellung.mjs) geteilt. Weder der lokale noch der webbasierte MCP-Zugang bekommen weitere Werkzeuge, Leserechte oder Schreibrechte. Die KI ändert nicht den synchronisierten Arbeitsstand.
- Das Modell darf nur ausgewählte Zeilen der unterstützten JS- und CSS-Dateien vorschlagen. Keine API-, Datenbank- oder Paketänderungen. Ein geänderter Ausgangsstand erfordert einen neuen Ansatz. Die App prüft Syntax und `git apply --check`. Für die Bildprobe laufen die Vorlagen mit Beispieldaten in QuickJS/WASM ohne Host-Funktionen. Ein separater, netzloser Browser erhält bereinigtes HTML, kein ausführbares JavaScript. Die App erhält nur Bilder. Das ersetzt keine Funktionsprüfung.
- Für eine Übernahme den Patch und die tatsächlichen Abläufe separat prüfen. Erst danach gehört eine Änderung in einen eigenen Branch und ggf. in einen Pull Request gegen `staging`.

`npm test` prüft u. a. Konflikte, Sitzungen, abgelehnte Aufträge, Widerruf und Neustart. `npm run test:ki` prüft die Oberfläche in zwei Browserprofilen mit reproduzierbaren Modellantworten, ohne ein Abo zu belasten.
