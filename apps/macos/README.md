# Mitte für macOS

Die [Desktop-App](../desktop/) öffnet den bestehenden Arbeitsbereich unter [mitte.de/os/](https://mitte.de/os/). Sie verwendet dieselbe Anmeldung mit zweitem Faktor und dieselben Zugriffsrechte. Änderungen in der installierten App sind echte Änderungen an MITTE OS.

## Bedienung

Ziehe „Mitte“ aus dem geöffneten Installationspaket in „Programme“. Starte die App von dort. Beim ersten Öffnen siehst du unter der [MITTE-Wortmarke](../desktop/medien/Wortmarke.svg) und dem Leitsatz des Projekts fünf Dock-Symbole. Die Kontur der Wortmarke und der Farbverlauf stammen von [mitte.de](../../quellen/mitte.de/website/punkte.js). Ein Klick zeigt deine Wahl sofort im Dock. „Auswahl übernehmen“ speichert sie und öffnet den Arbeitsbereich. Wenn du das Symbol später änderst, stellt „Abbrechen“ oder die Escape-Taste das gespeicherte Symbol wieder her. „Aussicht“ ist vorausgewählt und bleibt das feste Symbol im Finder. Die Auswahl und die Einstellung für Mitteilungen werden im jeweiligen macOS-Benutzerkonto gespeichert.

| Aktion | Tastatur |
| --- | --- |
| Dock-Symbol ändern | ⌘, |
| Suchen | ⌘K |
| Start, Nachrichten, Aufgaben | ⌘1, ⌘2, ⌘3 |
| Zurück oder vorwärts | ⌘[ oder ⌘] |
| Neu laden | ⌘R |
| Fenster ausblenden, Benachrichtigungen weiter empfangen | ⌘W |
| App beenden | ⌘Q |

Der Arbeitsbereich öffnet sich mittig auf dem Bildschirm mit dem Mauszeiger. Er nutzt rund 72 Prozent der verfügbaren Breite und 86 Prozent der Höhe. Menüleiste und Dock bleiben frei. Die Symbolauswahl hat ein eigenes, kleineres Format. Beim späteren Ändern des Symbols bleiben Größe und Position des Arbeitsbereichs erhalten.

Das Fenster kommt ohne zusätzliche Titelleiste aus. Zum Verschieben kannst du eine freie Stelle am oberen Fensterrand ziehen. Die Pfeile neben den Fensterknöpfen erscheinen erst, wenn es ein Ziel gibt. Nach der Abmeldung erscheint direkt die Anmeldung. Der Verlauf wird beim Übergang zwischen Anmeldung und Arbeitsbereich geleert. Unter „Hilfe“ erreichst du die öffentliche Website im Browser.

Das Dock zeigt die Anzahl ungelesener Nachrichten. Neue Direkt- und Gruppennachrichten lösen eine Mitteilung aus, auch wenn du gerade in einem anderen Bereich der App arbeitest. Beim Lesen des betreffenden Gesprächs bleibt die App still. Beim Start zählen bereits vorhandene Nachrichten nur für das Dock.

Die Mitteilung nennt nur die Anzahl neuer Nachrichten. Ein Klick öffnet das zugehörige Gespräch oder bei mehreren Gesprächen die Nachrichtenübersicht. Zum Empfang muss die App laufen. Unter „Systemeinstellungen → Mitteilungen → Mitte“ kannst du die Anzeige erlauben. Im Menü „Mitte“ lassen sich Mitteilungen abschalten.

Im sichtbaren Fenster verwendet die App den vorhandenen Abgleich der Weboberfläche. Ein ausgeblendetes Fenster prüft nach drei Sekunden und danach alle zehn Sekunden den Lesestand, ohne die Sitzung zu verlängern. Beim Abmelden werden der Zähler und die für Mitteilungen gemerkten Nachrichtenkennungen gelöscht.

Direktlinks wie `mitte://os/aufgaben` öffnen die passende Seite in der installierten App. Bei abgelaufener Sitzung gilt der vorhandene Anmeldeablauf. Gewöhnliche HTTPS-Links von außerhalb öffnen sich weiterhin im Browser.

## Updates

Für den Wechsel von einer lokalen „MITTE OS“-Vorabversion auf „Mitte“ v0.2 (0.2.0) die bisherige App beenden und die neue Fassung aus dem DMG installieren. Die Vorabversionen 0.2.1 und 0.2.2 haben höhere Versionsnummern und erhalten diesen Wechsel deshalb nicht als automatisches Update. Mitte verwendet das vorhandene Profil weiter, sofern noch kein neues eingerichtet wurde.

Die installierte App prüft kurz nach dem Start, nach dem Aufwachen und im laufenden Betrieb ungefähr alle vier Stunden auf eine neue Version. „Mitte → Nach Updates suchen …“ startet die Prüfung sofort. Fehler bei der manuellen Suche erscheinen rechts oben im Fenster. Die automatische Suche bleibt im Hintergrund.

Erst nach erfolgreichem Download und Prüfung erscheint rechts oben der blaue Knopf **Neu starten**. Ein Klick installiert die neue Version und öffnet die App erneut. Solange die Weboberfläche wegen laufender oder fehlgeschlagener Speichervorgänge das Schließen verhindert, bleibt die App offen. Noch nicht abgeschickte Formulare und lokale Entwürfe sollten vor dem Neustart abgeschlossen werden. Ein vorbereitetes Update kann auch beim normalen Beenden installiert werden. Grundlage ist der [native Update-Dienst von Electron](https://www.electronjs.org/docs/latest/api/auto-updater).

Der [Hauptprozess](../desktop/hauptprozess.cjs) trennt die lokale Symbolwahl und den Update-Knopf vom online geladenen Arbeitsbereich. Die Weboberfläche erhält keine Steuerung des Update-Dienstes und keinen Zugriff auf Node.js. Die Sitzung wird im eigenen Browserprofil der App aufbewahrt. Die App legt keine Passwortdatei an. Der [Sicherheitsleitfaden von Electron](https://www.electronjs.org/docs/latest/tutorial/security) erläutert die Trennung von Webinhalten und nativen Funktionen.

## Entwickeln und prüfen

Vorausgesetzt werden ein Mac, Node.js ab Version 24, das eingebundene Website-Repository und für den vollständigen Abgleich PostgreSQL 17 mit `initdb` und `pg_ctl` im Suchpfad. Im Stammverzeichnis des Projekts beginnen.

```sh
npm ci --ignore-scripts
cd apps/desktop
npm ci --ignore-scripts
./node_modules/.bin/install-electron
npm run test:kompatibilitaet
```

Der [Kompatibilitätstest](../desktop/tests/kompatibilitaet.sh) startet eine lokale Datenbank und den nächsten Stand von Web und Server. Für jeden Versionsstand mit der Git-Markierung `mac-vX.Y.Z` führt er die damaligen App-Quellen mit der zugehörigen Electron-Version gegen diesen lokalen Dienst aus. Alle Testkonten und Sitzungen sind isoliert. Die Prüfung umfasst Anmeldung mit zweitem Faktor, erneutes Öffnen, Symbolwahl, Direktlinks, Verlauf, Nachrichtenzähler, Mitteilungen, Abmeldung, Netzverlust und Neustart. Der Test fängt die Mitteilung vor der Anzeige durch macOS ab und simuliert den Klick. Die [automatische Prüfung](../../.github/workflows/pruefen.yml) läuft vor der Veröffentlichung auf Staging auf je einem Mac mit Apple-Chip und einem Intel-Mac.

- `npm test` prüft Adressregeln, Nachrichten und Update-Zustände.
- `npm run test:app` prüft ohne PostgreSQL die Oberfläche mit einer lokalen Datenbank im Arbeitsspeicher.
- `npm run test:paket -- arm64` und `npm run test:paket -- x64` öffnen die fertigen Pakete schreibgeschützt. Die Prüfung umfasst die Signaturen, die Update-Prüfsumme, die Prozessorarchitektur, beide Symbole, die Verknüpfung zum Programme-Ordner, den Hintergrund und die Positionen im Finder.
- `npm run test:wechsel` erstellt zwei signierte Test-Apps mit eigener Kennung und prüft das Herunterladen, den Klick und den tatsächlichen Wechsel von der aktuellen Paketversion auf eine simulierte nächste Korrekturversion über einen lokalen Dienst. Dafür wird eine gültige Developer ID Application benötigt.
- `npm start` öffnet standardmäßig den echten Dienst. Für die lokale Entwicklung kann `MITTE_TEST_ORT` eine Adresse wie `http://127.0.0.1:4321` vorgeben. Installationspakete ignorieren diese Einstellung.

## Pakete und Veröffentlichung

Im Verzeichnis `apps/desktop` erstellt `npm run paket -- arm64` die Fassung für Apple Silicon und `npm run paket -- x64` die Intel-Fassung. Für den Paketbau werden Xcode, Google Chrome und eine Developer ID Application im Schlüsselbund verwendet. Der Paketbau erzeugt den [Hintergrund](Installation.html) für normale und hochauflösende Bildschirme. Das [Laufwerkssymbol](Laufwerk.svg) verwendet das Monogramm „Aussicht“. Beide Befehle erzeugen unter `ausgabe/<Architektur>/` eine signierte App, ein signiertes DMG zum Installieren, ein ZIP für Updates und eine JSON-Datei mit Versionsnummer, Dateigröße und SHA-256-Prüfsumme. Sie laden die Pakete nirgends hoch.

Für die Verteilung außerhalb des App Store werden beide Fassungen [von Apple geprüft](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow). Erst mit der ausdrücklichen Option `--apple-pruefung PROFILNAME` nach der Architektur sendet der Paketbau App und DMG an Apple und heftet die Prüfbestätigung an. Der Profilname verweist auf einen vorhandenen Eintrag für `notarytool` im Schlüsselbund. Das ZIP und seine Prüfsumme werden nach dem Anheften neu erstellt.

### Freigabe und Aktualisierungen

1. Die Desktop-Version in `apps/desktop/package.json` und der zugehörigen Sperrdatei gemeinsam erhöhen. Alle Tests ausführen und die geprüften App-Quellen mit `mac-vX.Y.Z` markieren.
2. Beide Pakete für die Verteilung mit derselben Signaturidentität wie die installierte Version erstellen. Die Installation und den Wechsel auf beiden Prozessorfamilien prüfen.
3. DMG und ZIP für beide Architekturen unter der jeweiligen GitHub-Veröffentlichung `mac-vX.Y.Z` bereitstellen. Die Dateinamen aus dem Paketbau beibehalten.
4. Erst wenn die Downloads erreichbar sind, die Dateien `mitte-mac-arm64.json` und `mitte-mac-x64.json` unter der festen GitHub-Veröffentlichung `mac-aktuell` austauschen. Das [Dateiformat von Squirrel.Mac](https://github.com/Squirrel/Squirrel.Mac#update-file-json-format) verweist auf die versionsgebundenen ZIP-Dateien. Die App verwendet nur neuere Versionen. Eine Korrektur erhält deshalb eine höhere Versionsnummer.

Die Veröffentlichung ist vom lokalen Paketbau getrennt. Vor der Freigabe im Web beide Downloads ohne Anmeldung abrufen und ihre Prüfsummen mit den geprüften Paketen vergleichen.
