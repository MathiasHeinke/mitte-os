# Hinweise für die Arbeit an MITTE OS

Diese Regeln gelten für das gesamte Repository. Lies vor einer Änderung die [Anleitung für Beiträge](CONTRIBUTING.md) und die Tests des betroffenen Bereichs.

## Änderung vorbereiten

- Schreibe Code auf Englisch: Bezeichner, Kommentare, Testnamen, Datei- und Ordnernamen. Oberflächentexte, Dokumentation und Commit-Nachrichten bleiben deutsch. Bestehende Datenbankfelder, API-Pfade und gespeicherte Schlüssel behalten ihren deutschen Namen, bis es dafür eine Migration gibt. Behalte Eigennamen und technisch vorgegebene Bezeichner bei.
- Kläre das beobachtbare Ziel. Nenne die Aufgabe, falls es eine gibt. Reproduziere Fehler mit erfundenen Daten und ergänze eine Prüfung, die den Fehler erkennt.
- Arbeite in kleinen Schritten. Verwende die vorhandenen Komponenten, Eingabehilfen und [Auswahlfelder](README.md#gestaltung-von-auswahlfeldern). Prüfe auf dem Server, wer lesen und ändern darf.
- Zeige vor einem Versand oder einer Freigabe, wer was erhält. Kennzeichne interne Notizen. Behalte Eingaben bei Fehlern und mache den nächsten Schritt verständlich.

## Aufgaben in MITTE OS pflegen

- Prüfe vor dem ersten Arbeitsschritt unter **Aufgaben** die [Roadmap](https://mitte.de/os/aufgaben/roadmap) und suche nach einer passenden Aufgabe. Verwende den bestehenden Eintrag. Fehlt für einen eigenständigen Auftrag eine Aufgabe, lege sie im richtigen Projekt an. Vermeide doppelte Einträge.
- Setze die Aufgabe bei Arbeitsbeginn auf **In Arbeit** und hinterlege die verantwortliche Person. Behalte bestehende Zuständigkeiten bei. Ordne die Aufgabe dem vereinbarten Release zu, sobald das Ziel feststeht. Prüfe die Zuordnung während der Entwicklung, besonders wenn sich der Umfang ändert. Verschiebe Aufgaben nur nach einer entsprechenden Entscheidung.
- Hake jede Aufgabe sofort als **Erledigt** ab, sobald das beschriebene Ergebnis umgesetzt und geprüft ist. Warte damit nicht bis zur nächsten Sammelfreigabe. Gehört die Veröffentlichung selbst zum Auftrag, schließe diese Aufgabe erst nach der Prüfung auf der Zieldomain ab. Halte den Status des Releases separat aktuell.
- Bleibt Arbeit offen, halte den konkreten Grund und den nächsten Schritt fest. Öffne eine als erledigt markierte Aufgabe wieder, wenn ihr Ziel noch nicht erreicht ist. Verwende **Abgelehnt** nur nach einer ausdrücklichen Entscheidung.
- Nutze die Oberfläche oder den freigegebenen MCP-Zugang. Prüfe nach dem Speichern Status und Release. Falls Schreibrechte fehlen, nenne bei der Übergabe die betroffenen Aufgaben und die ausstehende Änderung. Erwähne die Aufgabennummern im Pull Request.

## KI-Anbindung bei jeder Codeänderung prüfen

- Prüfe, wie sich die Änderung auf den lokalen und den webbasierten [MCP-Zugang für KI-Apps](apps/mcp/) auswirkt. Berücksichtige auch geänderte Felder, Statuswerte, Links, Rechte und Automationen. Halte im Pull Request kurz fest, was sich ändert oder warum beide Zugänge unberührt bleiben.
- Nutze dieselben Geschäftsregeln wie die Oberfläche. Gib neue Funktionen und Daten nur nach bewusster Entscheidung frei. Prüfe Leserechte, Schreiben und private Nachrichten getrennt. Bestehende Freigaben dürfen durch eine Änderung keine zusätzlichen Rechte erhalten.
- Passe bei Bedarf Werkzeuge, Beschreibungen, Beispiele und Tests gemeinsam an. Prüfe erlaubte und verweigerte Zugriffe sowie den Widerruf mit erfundenen Daten. Teste bei Änderungen an der Webanbindung auch die Weiterleitung auf beiden Domains.

## Schrift und Lesbarkeit

- Beachte bei Änderungen der Oberfläche die [Regeln zur Schrift](CONTRIBUTING.md#schrift-im-arbeitsbereich). Übernimm für Listentitel die gemeinsame Schriftstärke und prüfe im Browser, dass die künstliche Verdickung ausgeschaltet bleibt.

## Vor der Übergabe

- Prüfe den Erfolgsfall, fehlende Rechte, wiederholte Eingaben und eine unterbrochene Verbindung. Prüfe bei gemeinsamen Daten auch zwei gleichzeitig geöffnete Fenster und die vorherige Client-Version.
- Teste eine geänderte Oberfläche schmal und breit, mit Tastatur und in der Desktop-App. Schütze Entwürfe, Fokus und Leseposition. Nutze die [Prüfbefehle](CONTRIBUTING.md#lokal-prüfen) und benenne ausgelassene Prüfungen.
- Prüfe den vollständigen Unterschied auf unbeabsichtigte Änderungen, private Daten und Zugangsdaten. Verwende in Bildern, Protokollen und Tests ausschließlich fiktive Konten.
- Halte die dauerhaften Zweige `staging` und `main` auseinander. **Staging verwendet echte Daten.** Führe Schreib-, Lösch- und Versandtests lokal aus. Veröffentliche nur im freigegebenen Umfang.
- Beschreibe im Pull Request die Nachbesserungen und Tests. Unterscheide lokale Vorschau, Staging und Livebetrieb. Nach bestätigter Veröffentlichung den Beitrag würdigen und auf den ausgelieferten Commit und gegebenenfalls den Changelog verweisen. Bereite den Kommentar als Entwurf vor, wenn die Freigabe zum Veröffentlichen fehlt.

## Dokumentation und Betrieb

- Vor jedem Pull Request README, Handbuch, öffentliche Anleitung und betroffene Artikel in MITTE OS prüfen. Im Pull Request den Stand oder die fehlende Auswirkung nennen.
- Datenbankänderungen als fortlaufende Dateien unter `apps/staging/migrations/` anlegen. Bestehende Dateien nach der Freigabe unverändert lassen. Alten und neuen Stand mit erfundenen Daten testen.
- Ein Merge auf Staging gibt keine Änderung der gemeinsamen Datenbank frei. Vor dem Einspielen die separate Freigabe, eine aktuelle Sicherung und den Wiederherstellungsweg prüfen.
