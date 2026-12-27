# MIT-16 · Frühere lokale Testgruppe

Für neue Aufgaben nutze [Vorschläge mit Git und MCP](vorschlaege.md). Diese Seite betrifft nur getrennt gespeicherte lokale Vorabstände. Das Testverfahren ist kein Zugang zur gemeinsamen Website.

Zwei Mitglieder probieren zur selben Zeit etwas Unterschiedliches aus. Der eine zeigt das Profilbild im geöffneten Menü ganz schlicht, die andere trennt es mit einer Linie von den Menüpunkten. Beide arbeiten an derselben Aufgabe. Niemand muss auf eine Übergabe warten oder das Abo der anderen Person kennen.

## Einstieg

Dies ist eine lokale Erweiterung des Forks, kein Dienst auf mitte.de. Sie setzt den [lokalen KI-Start](auftragski.md) voraus. Verwende auf jedem Mac denselben Code-Stand und eine eigene bestehende ChatGPT-Anmeldung in der Codex CLI. MITTE konfiguriert Codex nur für den jeweiligen Kindprozess, nicht global. Getestet mit Node 24, Git, OpenSSL, Google Chrome, macOS und Codex CLI 0.180.0-alpha.5.1. Die App-Server-Schnittstelle ist versionsabhängig.

1. Starte `npm run mitte:ki -- --vorab`. Öffne unter **Aufgaben** die gewünschte Aufgabe und dann **Lokale Testgruppe**.
2. **Neuer Arbeitsraum**: Titel und Beschreibung kontrollieren, Name und betroffene Ansicht wählen. Die Leitung eröffnet die Runde. Eine neue Runde erhält eine eigene Nummer und übernimmt keine früheren Einladungen. Die Aufgabe bleibt im normalen Arbeitsbereich erhalten. Ein bisheriger Einzelentwurf lässt sich über **Meine Einzelarbeit als Entwurf laden** übernehmen, wenn die Ansicht passt.
3. **Team**: Trage den Namen der anderen Person ein und kopiere ihre einmalige Einladung. Übergib sie nur dieser Person auf einem vertraulichen Weg. Die Einladung ist ein Zugang, keine geprüfte Identität. Sie gilt 15 Minuten, die persönliche Mitgliedschaft auf dem anderen Gerät höchstens 30 Tage. Der Name wird durch die Einladung zugewiesen.
4. **Auf dem zweiten Mac**: Erst die Verbindung wie unten beschrieben herstellen. Im eigenen lokalen MITTE eine Aufgabe öffnen, **Lokale Testgruppe → Mit Einladung beitreten** wählen und den Code einfügen. Auch bei einer anderen lokalen Ausgangsaufgabe gilt der im Arbeitsraum gezeigte Titel und Text. Verbundene Räume sind im eigenen Profil unter **Arbeitsräume** wiederzufinden.
5. **Mein Entwurf**: Jede Person kann eine andere Ergänzung, ein eigenes Modell und einen eigenen Zeitpunkt wählen. **Eingabe prüfen** zeigt den Inhalt, bevor du den Abo-Lauf bestätigst. **Anhalten** betrifft nur deinen Lauf. Bei **Nachbessern** wird die eigene private Codex-Sitzung fortgesetzt, soweit sie unverändert verfügbar ist.
6. **Mit dem Team teilen** zeigt vor dem Senden die Empfänger und den Inhalt. Vergib eine Bezeichnung. Nur diese Bezeichnung, Anzeigename, Modellfamilien, Versionsbezug und der eigentliche Patch werden zum gemeinsamen Stand. Nicht abgeschickte Texte, Arbeitsverlauf, Sitzungsdaten und Bilder werden nicht übertragen. Achte auch auf sensible Angaben im Patch selbst.
7. **Vergleich**: Eine oder zwei Fassungen auswählen. Die Vorschau wird aus der eigenen Codebasis neu erzeugt. Wechsle zwischen Desktop und Handy. **Als Grundlage verwenden** legt die gewählte Fassung im eigenen Entwurfsverlauf ab; der vorherige Stand bleibt zurückholbar. Keine automatische Zusammenführung.
8. Die Leitung lässt den genauen geteilten Stand unabhängig gegenprüfen. Familien, die an der Fassung mitgeschrieben haben, sind ausgeschlossen. Von einem anderen Gerät gemeldete Modellfamilien sind Angaben des Mitglieds, kein Herkunftsnachweis. Erst **Für das Team auswählen** schließt die Runde ab. Auswahl, Prüfmodell und eine optionale Begründung werden sichtbar. Der Patch kann gespeichert werden. Ein Git-Merge oder eine Veröffentlichung findet nicht statt. Eine weitere Runde ist möglich.

## Verbindung zwischen Geräten

Der Rechner der Leitung muss während der Zusammenarbeit laufen. Der MCP-Dienst lauscht nur auf `127.0.0.1`. Die App öffnet keinen öffentlichen Port. Ein Code allein stellt keine Internetverbindung her.

Wer bereits einen berechtigten SSH-Zugang zum Rechner der Leitung hat, kann auf dem **zweiten** Rechner einen lokalen Tunnel aufbauen. Ersetze beide Portangaben durch den beim Kopieren angezeigten Port und das Ziel durch den vorhandenen SSH-Zugang:

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:PORT:127.0.0.1:PORT nutzer@rechner-der-leitung
```

Ist der Port auf dem zweiten Rechner belegt, wähle für den **ersten** Port einen anderen freien lokalen Port und trage ihn beim Beitritt unter **Anderer lokaler Tunnel-Port** ein. Der zweite bleibt der Port der Leitung. Wenn die App nach einem Neustart einen Portwechsel meldet, passe nur das Ziel des bestehenden Tunnels an. Das Zertifikat ist an die Einladung gebunden. Keine Systemzertifikate installieren, keine Firewall öffnen. Den Tunnel nach dem Test mit Strg+C beenden. Ohne bereits vereinbarten Zugang keine fremde Maschine freischalten.

**Auf einem einzelnen Mac** gibt es für den Ablauf zusätzlich **Team → Zweites Testprofil hinzufügen**, dann **Fenster → Zweites Testprofil öffnen**. Dieses Profil arbeitet nur mit lokalen Modellen. Es erbt kein ChatGPT- oder Google-Abo. Für zwei eigenständige Codex-Anmeldungen sind getrennte Installationen mit je eigenem Betriebssystemkonto und angemeldeter CLI vorgesehen. Die Testprofile innerhalb desselben Betriebssystemkontos sind keine Sicherheitsgrenze.

## Wo die Daten liegen

- Der gemeinsame Arbeitsraum liegt beim Gastgeber in `daten/auftragski/mitte.sqlite`: Mitgliedschaften, Schlüsselprüfwerte, Bindung an den Aufgabenstand, explizit geteilte Stände und die Auswahl. Die Beschreibung kommt aus der lokalen Aufgabe, nicht aus Direktnachrichten. Das Einbeziehen privater Kommentare ist in diesem Modus nicht möglich.
- Der persönliche Stand liegt je Mitgliedschaft auf dem eigenen Gerät unter `daten/auftragski/parallel/`. Dort liegen auch die lokalen Zugangsdaten, das TLS-Material und die privaten Git-Arbeitskopien. Das kleine Git-Depot hat kein Remote. Es enthält nur den freigegebenen Ausschnitt der MITTE-Oberfläche, keine gesamte Projektkopie und keine laufenden Dienste. Die Arbeitskopien unterschiedlicher Stände werden nicht überschrieben.
- Lokale Codex-Threads können im Codex-Profil des jeweiligen Benutzers verbleiben. Der App Server prüft vor der Wiederaufnahme die lokale Konto- und Thread-Zuordnung und den letzten abgeschlossenen Schritt. Nach einer Änderung außerhalb von MITTE oder einem Abbruch gibt es keine stille Wiederverwendung des fremden Kontexts. Neue Anläufe und Modellwechsel werden nicht selbstständig gestartet.
- **Zugang beenden** sperrt weitere Raumaufrufe der betroffenen Mitgliedschaft, nicht die getrennte lokale Codex-Anmeldung. Es gibt keinen Fernzugriff zum Löschen bereits empfangener Kopien. Frühere geteilte Entwürfe bleiben im Raum. Der Ordner `daten` gehört weder in Git noch in ein Weitergabepaket.
- Bei Codex oder Neon geht der bestätigte Inhalt an den jeweiligen Anbieter. Auch bei lokaler Koordination ist das kein reiner EU-Selbstbetrieb. Für lokale Inferenz gibt es die eingerichteten lokalen Modelle; verwende nur Testinhalte.

## Schnittstellen

- Der [Codex App Server](https://learn.chatgpt.com/docs/app-server) läuft je Auftrag über private Standardein-/ausgabe. Vor einem Modellaufruf werden ChatGPT-Anmeldung, Freigaben, Modell und schreibgeschützte Umgebung geprüft. Ein auf diesen Lauf begrenzter stdio-MCP-Server bietet nur `quelltext_lesen`. Über `mcpServer/tool/call` liest der App Server die freigegebenen Zeilen aus der eigenen Arbeitskopie. Abweichungen zur Eingabevorschau blockieren den Auftrag. Das Modell liefert strukturierte Änderungen, keine Shell-Befehle.
- Zwischen Geräten läuft auf dem Rechner der Leitung ein eigener [MCP](https://learn.chatgpt.com/docs/extend/mcp)-Dienst über HTTPS mit fest gebundenem Zertifikat. Er kennt nur `aufgabe_lesen`, `fassung_lesen` und `fassung_teilen`. Raum und Mitglied folgen aus der persönlichen Berechtigung. Die Leitung entscheidet ausschließlich in ihrem lokalen Client.
- Die bisherige [MITTE-Anbindung für KI-Apps](../apps/mcp/README.md) und ihre OAuth-Rechte werden nicht erweitert. Es gibt weder einen universellen Schreibzugang zu privaten Entwürfen noch einen von außen erreichbaren Codex App Server.

## Nachvollziehen

`node --test tests/parallel.test.mjs` prüft mit synthetischen Konten und kontrollierten Modellantworten unter anderem Parallelität, Sitzungsbindung, Git-Isolation, MCP, Wiederanlauf, Einmalcodes, Portweiterleitung, Versionskonflikte und Widerruf. `npm run test:parallel` prüft die tatsächliche Oberfläche mit zwei getrennten lokalen Diensten, ohne ein Abo zu belasten. Für einen Endtest mit echter Inferenz gelten die Schritte oben. Zwei gleichzeitige Prozesse auf einem Mac belegen noch keine zwei unterschiedlichen Abo-Inhaber.
