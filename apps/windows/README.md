# Mitte für Windows

Die App verwendet den [gemeinsamen Electron-Code](../desktop/) und lädt [mitte.de/os/](https://mitte.de/os/). Die installierte Version arbeitet mit echten Daten. Anmeldung, geschützte Entwürfe, Verlauf, Benachrichtigungen und Lesestand verwenden dieselben Abläufe wie auf dem Mac.

## Öffentliche Beta

Im Browser führt „Mitte App laden“ im Kontomenü zu den [beiden vollständigen Windows-Installern](https://github.com/christianreber/mitte-os/releases/tag/windows-v0.2.0.2-beta.1). Für Intel und AMD wähle x64, für ARM64 die ARM64-Datei. Unter „Einstellungen → System → Info“ findest du den Systemtyp.

Die Beta ist unsigniert. Windows kann vor einem unbekannten Herausgeber warnen. Lass den Windows-Schutz eingeschaltet. Die Prüfsummen stehen bei der Veröffentlichung. Updates installierst du von Hand über die vorhandene App. Bei der Beta bleiben automatische Updates deaktiviert.

## Lokale Testversion

Eine kurze [Anleitung für den Test](Testen.txt) liegt den Paketen bei. Auf Intel- und AMD-PCs genügt der Installer für x64. Windows auf ARM nutzt den ARM64-Installer. Der kleine Starter kann im entpackten Testordner selbst die passende Datei wählen. Er prüft deren SHA-512-Prüfsumme vor dem Start. Die Installation gilt nur für das aktuelle Windows-Konto.

Beim ersten Start und nach einer Deinstallation mit anschließender Neuinstallation zeigt Mitte die Symbolauswahl. Erst „Auswahl übernehmen“ öffnet den Arbeitsbereich oder die Anmeldung. Ein Neustart oder eine Installation über die vorhandene App behält die Auswahl bei. Die Deinstallation lässt das lokale Profil mit Sitzung und Mitteilungseinstellungen bestehen. Melde dich vor der Deinstallation ab, um die Sitzung zu beenden.

Das Menü links oben und die Alt-Taste öffnen die Windows-Menüs. Strg + Komma öffnet die Symbolauswahl. Ein Klick zeigt eine Vorschau, Escape verwirft sie. Beim Bestätigen aktualisiert Mitte die eigenen Verknüpfungen im Startmenü und auf dem Desktop. Bereits angeheftete oder vom System zwischengespeicherte Symbole können ihr vorheriges Aussehen behalten. Entfernte Verknüpfungen werden nicht erneut angelegt.

Das X blendet das Fenster in den Infobereich aus. Dort lässt es sich öffnen und beenden. Ist der Infobereich nicht verfügbar, beendet das X die App. Strg + Q beendet sie ebenfalls. Die Aufgabenleiste zeigt die Zahl der ungelesenen Nachrichten bis 9, danach „9+“. Im Infobereich steht die genaue Zahl. Die [Windows-Mitteilungen](https://www.electronjs.org/docs/latest/tutorial/notifications) nennen keine vertraulichen Inhalte. Ein Klick öffnet das zugehörige Gespräch.

Die fünf [Motive](motive/) verwenden die bestehende MITTE-Gestaltung. „Aussicht“ ist als freistehendes M ausgeführt. Unter 48 Pixeln wird die Wortmarke auf das Monogramm reduziert. Der [Generator](symbole.cjs) erzeugt je Motiv die 15 Größen für Titelleiste, Taskleiste, Infobereich, Startmenü und Explorer nach [Microsofts Gestaltungsrichtlinien](https://learn.microsoft.com/en-us/windows/apps/design/iconography/app-icon-design) und [Größentabelle](https://learn.microsoft.com/en-us/windows/apps/design/iconography/app-icon-construction).

## Lokal bauen und prüfen

Im Stammverzeichnis mit Node.js ab Version 24 beginnen. Für die automatisierten Oberflächentests wird das eingebundene Website-Repository benötigt.

```sh
git submodule update --init quellen/mitte.de
npm ci --ignore-scripts
npm ci --prefix apps/windows --ignore-scripts
cd apps/desktop
npm ci --ignore-scripts
node node_modules/electron/install.js
npm test
npm run test:windows-update
npm run symbole:windows
npm run test:app
npm run paket:windows
npm run test:windows-paket
```

Die Windows-Pakete lassen sich auch auf dem Mac erstellen. Die Oberfläche im Befehl `test:app` läuft auf dem jeweiligen Betriebssystem mit einem lokalen Dienst und einem fiktiven Konto. Die [Prüfung der Installer](../desktop/tests/windows-paket.cjs) entpackt die Dateien, vergleicht den Programmcode und kontrolliert Prozessor, Symbole, Rechte und Integrität. Der [Windows-Test](installation-pruefen.ps1) installiert und entfernt die App nur auf einer frischen Windows-Prüfmaschine. Erst dort lassen sich das reale Windows-Fenster und die Verknüpfungen prüfen.

Unter `apps/desktop/ausgabe/windows/Testpaket` liegen die drei EXE-Dateien und die Anleitung zusammen. Der Befehl `npm run paket:windows -- x64` bzw. `-- arm64` erstellt nur den jeweiligen vollständigen Installer. Für einen neuen Starter immer beide Pakete gemeinsam bauen.

Auf einem ausreichend großen Windows-Desktop prüft die folgende Schleife zusätzlich 100, 125, 150 und 200 Prozent Skalierung. Die App verwendet in jedem Durchlauf ein neues Testprofil. Die Prüfung erwartet nach acht Wechseln zur Symbolwahl exakt dieselbe Fensterposition und Größe.

```powershell
try {
  foreach ($faktor in '1','1.25','1.5','2') {
    $env:MITTE_TEST_SKALIERUNG = $faktor
    npm.cmd run test:app
    if ($LASTEXITCODE -ne 0) { throw "Fensterprüfung bei Faktor $faktor fehlgeschlagen" }
  }
} finally {
  Remove-Item Env:MITTE_TEST_SKALIERUNG -ErrorAction SilentlyContinue
}
```

Die Windows-Prüfung in GitHub Actions ist für [x64 und ARM64](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) eingerichtet. Sie prüft beide Archive und installiert auf jeder Maschine das vom Starter gewählte Paket. Der Test vergleicht den Prozessor der installierten EXE mit dem der Maschine und prüft das Verhalten nach Update und Neuinstallation.

## Signaturen und Updates

Die lokale Testversion ist unsigniert. Der kleine Starter arbeitet mit den beigelegten Dateien. Die Windows-Updateprüfung ist deaktiviert.

Der normale Paketbau bleibt auch auf einem eingerichteten Signierrechner unsigniert. Für die signierte Fassung auf Windows mit PowerShell 7 den exakten Zertifikatsnamen (CN) als `MITTE_WINDOWS_HERAUSGEBER` setzen. Zwei Wege stehen zur Verfügung.

- Für [Microsoft Artifact Signing](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart) die Identität des Herausgebers bestätigen, ein öffentlich vertrauenswürdiges Zertifikatsprofil einrichten und der Build-Identität das Signieren für dieses Profil erlauben. Die authentifizierte Build-Umgebung stellt `MITTE_SIGNATUR_ENDPUNKT`, `MITTE_SIGNATUR_KONTO` und `MITTE_SIGNATUR_PROFIL` bereit. Electron Builder verwendet dafür sein Azure-Signaturmodul.
- Für ein lokales Zertifikat die drei Dienstvariablen weglassen. Der Paketbau sucht den Herausgeber im Windows-Zertifikatsspeicher. Alternativ unterstützt Electron Builder `WIN_CSC_LINK` mit `WIN_CSC_KEY_PASSWORD`. Geheimnisse gehören ausschließlich in die geschützte Build-Umgebung.

Vor dem Bau in [package.json](../desktop/package.json) die dreiteilige technische `version` und die öffentliche `mitteVersion` kontrollieren. Für jedes Update muss die technische Version steigen. In `apps/desktop` mit `npm run paket:windows-signiert` beide Architekturen zusammen bauen. Dieser Befehl startet die Signierung. Er veröffentlicht nichts. Der Paketbau verlangt signierte Apps, Deinstallationsprogramme, beide NSIS-Installer und den Starter. Anschließend prüft er Paketinhalt, Updatekanal, Herausgeber, Signaturen und Zeitstempel von Apps, Installern und Starter. Das Ergebnis liegt unter `ausgabe/windows/Signiert/Freigabe-<Version>`.

Für die Abnahme zwei signierte Versionen in einer isolierten Prüfung verwenden. Auf x64 und ARM64 mit einem Testkonto Installation, Versionswechsel, Downloadabbruch, Wiederholung, Deinstallation und erneute Installation prüfen. Auch den Herausgeber der installierten `Uninstall Mitte.exe` prüfen. Bei minimierter App und nach Klick auf das X müssen Benachrichtigungen ohne Nachrichteninhalt eintreffen. Der Klick soll das richtige Gespräch öffnen. Die lokalen Update-Tests verwenden einen HTTP-Dienst auf 127.0.0.1 und simulieren die Zertifikatsprüfung. Sie führen keine heruntergeladene Datei aus.

## Reihenfolge für eine spätere signierte Freigabe

1. Die drei EXE-Dateien aus `windows-v<Version>` unter der gleichnamigen GitHub-Veröffentlichung bereitstellen. Der Starter kennt die SHA-512-Prüfsummen beider Installer. Er kann die passende Datei aus dem Ordner oder von dieser festen Adresse laden.
2. Beide Downloadziele prüfen. Dann die zwei geprüften Dateien `windows-x64.yml` und `windows-arm64.yml` aus `windows-aktuell` unter diesem festen Kanal bereitstellen. Sie verweisen direkt auf die signierten vollständigen Pakete der freigegebenen Version. Erst nach erfolgreichem Download und Signaturprüfung erscheint der Neustartknopf.
3. Erst danach in [navigation.js](../web/navigation.js) die beiden Beta-Links und den Hinweis zur fehlenden Signatur durch den signierten Starter ersetzen und die Downloadprüfung in [browser.mjs](../../tests/browser.mjs) anpassen. Die installierten Desktop-Apps blenden den Menüpunkt aus.
4. Wer die unsignierte Testversion verwendet, muss die erste signierte Version einmal manuell installieren. Eine Installation über die bisherige App behält die Symbolwahl bei.
