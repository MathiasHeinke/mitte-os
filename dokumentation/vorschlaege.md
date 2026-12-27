# MIT-16 · Gemeinsam an einer Aufgabe arbeiten

In der Aufgabe „Profilbild im geöffneten Kontomenü“ möchte Alex sehen, ob der Name neben das Foto passt. Kim probiert die schmale Fassung aus. Ihr Kommentar gehört zu genau diesem Vorschlag, auch wenn Alex inzwischen weitergearbeitet hat.

## In MITTE

1. **Einladen**: Die Person, die die Aufgabe erstellt hat, wählt ein Mitglied aus. Der Zugang gilt für die bisherigen und die künftigen Vorschläge dieser Aufgabe. Der Aufgabenlink allein gewährt keinen Zugang. Es wird keine E-Mail verschickt.
2. **Vorschlag machen**: Titel und Beschreibung genügen. Beim [lokalen KI-Start](auftragski.md) kann das erste Profil die Änderung mit der eigenen KI entwerfen. Wer im eigenen Werkzeug arbeitet, kann stattdessen den Auftrag kopieren. Erst **Vorschlag teilen** macht die Änderung für den gezeigten Kreis sichtbar.
3. **Ausprobieren**: Für das Profilmenü lassen sich langer Name, fehlendes Foto und schmale Ansicht einzeln prüfen. Öffne und schließe das Menü über den Namen. Vergleiche mit dem bisherigen Stand oder einer anderen Fassung. Die Seite läuft mit Beispieldaten, ohne die Kontofunktionen oder das JavaScript des Vorschlags im Browser auszuführen. Bei Textvorschlägen gibt es keine Menüprobe.
4. **Kommentieren**: Ein Kommentar innerhalb einer Fassung bleibt dort. Die allgemeinen Aufgabenkommentare sind davon getrennt. Über „Änderungen und Herkunft“ lässt sich der Link zur Fassung kopieren.
5. **Weiterbearbeiten** erstellt eine weitere Fassung im eigenen Zweig. **Eigene Variante** beginnt einen anderen Zweig, dessen Vorgänger die geöffnete Fassung ist. Eine neuere Version ersetzt frühere Rückmeldungen nicht.
6. **Auswählen**: Die Leitung hält fest, welchen Stand sie warum vorzieht. Das ist keine technische Freigabe und ändert keinen Projektcode. Nach einer Änderung des Auftrags oder einer neueren Fassung bleibt die damalige Wahl lesbar. Die Übernahme in MITTE OS geschieht unabhängig davon über einen geprüften Pull Request.

Unter **Beteiligte** kann die Leitung den Zugang beenden. Das wirkt bei der nächsten Abfrage, auch für verbundene KI-Apps. Bereits gelesene oder heruntergeladene Kopien bleiben beim Empfänger.

## Mit der eigenen KI

Die [MITTE-Verbindung](../apps/mcp/README.md#vorschläge-zu-aufgaben) kennt fünf zusätzliche Werkzeuge. Vorhandene Freigaben ändern sich nicht. Für die gemeinsame Arbeit müssen beide Personen **dieselbe MITTE-Instanz** benutzen, nicht zwei getrennte lokale Datenbanken. Eine Cloud-Anmeldung des Anbieters ist kein MITTE-Konto.

Ein geeigneter Auftrag: „Lies MIT-16 und den Vorschlag Kompakt. Prüfe den langen Namen ohne Bild. Zeige mir den Unterschied und die Empfänger. Teile erst nach meiner Bestätigung eine eigene Variante.“ Veröffentliche keine lokalen Verzeichnisse, Chats, Sitzungen oder Anmeldedaten.

### Lokale Probe ohne echtes Konto

Node.js ab 24.4, Git und für die lokale KI-Bildprobe Google Chrome bereithalten. Zum Testen auf einem Mac im frisch installierten Checkout:

```sh
npm run mitte:ki -- --mit-mcp
```

- In der Desktop-App arbeitet Alex Winter. Lade in MIT-16 **Kim Berger** ein. Unter **Fenster → Zweites Testprofil öffnen** kannst du dieselbe Aufgabe auch als Kim ausprobieren, ohne eine KI anzumelden.
- Der Starter schreibt den Startbefehl für einen stdio-Client ins Terminal. Gib **Programm und Argumente** des Befehls in der KI-App ein. Die Sitzung verwendet die fünf Vorschlagswerkzeuge des normalen MITTE-Servers als Kim. Keine globale Konfiguration ist erforderlich. Das ist eine lokale Testverbindung, keine persönliche Anmeldung auf mitte.de. Nur mit erfundenen Daten nutzen.
- Der Anschluss ist ein lokaler Unix-Socket in einem temporären Verzeichnis des Betriebssystemkontos. Andere Prozesse unter diesem Konto sind keine Sicherheitsgrenze. Beende die App mit ⌘Q, damit auch der Anschluss endet. Beim nächsten Start gilt ein neuer Pfad. Ohne `--mit-mcp` wird er nicht geöffnet.
- Für reguläre Zusammenarbeit, insbesondere auf zwei Geräten, die jeweilige MITTE-Verbindung mit eigener Anmeldung an demselben Dienst verwenden. Erst nach Bereitstellung dieser Version stehen die neuen Funktionen auch auf diesem Dienst zur Verfügung.

## Was wird versioniert?

Pro Aufgabe gibt es eine eigene Git-Historie. Der Server erzeugt mit Git die Commits und ein vollständiges Bundle. Der Zweig `ausgang` enthält den für diese Probe freigegebenen Ausschnitt aus `apps/web` (zwölf Textdateien), nicht das vollständige MITTE-Repository. `vorschlag-1`, `vorschlag-2` usw. tragen die Vorschläge. Jeder Commit enthält den damaligen Aufgabenstand und den Vorschlag unter `MITTE/`. Git nennt eine Kontonummer statt der privaten E-Mail-Adresse. Aufgabenbezug, Berechtigungen, Kommentare und begründete Entscheidungen bleiben in MITTE.

Unter **Export → Git-Paket laden** ist der Download nach der ersten geteilten Fassung verfügbar. Speichere das Paket in einem eigenen Ordner. Beispiel mit einem in `aufgabe.bundle` umbenannten Download:

```sh
git clone -b vorschlag-1 aufgabe.bundle probe
git -C probe bundle verify ../aufgabe.bundle
git -C probe log --all --graph --oneline
git -C probe diff origin/ausgang...HEAD -- apps/web
```

Der Browser nimmt einen vollständigen Text-Diff gegen den Ausgangsstand an. Für Änderungen an der ausgecheckten Fassung: `git -C probe diff origin/ausgang -- apps/web`. Der MCP erlaubt außerdem inkrementelle Diffs gegen den konkreten Vorgänger. Zur Übernahme nur die Änderungen unter `apps/web/` in einer getrennten Arbeitskopie prüfen. Keine Dateien oder Befehle aus einem fremden Paket ungeprüft ausführen. Die App akzeptiert keinen Bundle-Upload, keine Shellbefehle und keine fremden Repository-Adressen.

## Betrieb und Grenzen

- Der reguläre Server braucht Git im Suchpfad, einen schreibbaren temporären Ordner und die normalen Laufzeitpakete. Er führt keine Anmeldungen bei Modellanbietern aus. Beim lokalen KI-Start verarbeitet der gewählte Anbieter die vorab angezeigte Eingabe.
- Das Bundle gehört zum Versionsverlauf und bleibt auch bei einem Serverneustart erhalten. Lokal liegt es in der SQLite-Datenbank, beim gemeinsamen Dienst in `mitte.vorschlag`. Die Migration `006_vorschlaege.sql` muss vor Nutzung mit dem regulären Wartungsverfahren separat freigegeben werden. Ein PR wendet sie nicht an. Beim Rückweg liest die frühere Anwendung die Aufgaben weiter, aber nicht die neue Tabelle. Tabelle und Sicherungen aufbewahren.
- Höchstens 100 Fassungen, 500 Kommentare und 1.500 gespeicherte Aktionen je Aufgabe, 6 MiB je Bundle. Ein Entzug bleibt auch am Limit möglich. Keine automatische Löschung. Die Menüprobe zeigt die gerenderte Vorlage in einem getrennten, gesperrten Rahmen. Die Menüaktionen führen keine wirklichen Profiländerungen aus. Für Tastaturverhalten der App und Aktualisierung ohne Neuladen ist zusätzlich ein echter Funktionstest nötig.
- `npm run test:vorschlaege` testet die Kommunikation mit einem getrennten MCP-Prozess, den Versionswechsel, die Vorschau, die Auswahl und den Widerruf unter macOS oder Linux mit Chrome. Nur die Modellantwort ist darin vorgegeben. `node --test tests/vorschlaege.test.mjs` prüft unter anderem die Git-Historie mit einem echten Klon. Web-MCP und PostgreSQL laufen in der [isolierten Testumgebung](../CONTRIBUTING.md#lokal-prüfen).
