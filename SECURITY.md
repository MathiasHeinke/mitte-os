# Sicherheit bei MITTE

## Vertraulich melden

Schreibe an [christian@mitte.de](mailto:christian@mitte.de?subject=Sicherheit) und nenne das betroffene Projekt, die Version oder den Link, das beobachtete Verhalten und mögliche Folgen. Für sensible Einzelheiten zuerst einen geschützten Austausch vereinbaren. Keine Passwörter, Mitgliedsdaten, Schadprogramme oder vertraulichen Protokolle anhängen. Nutze dafür weder öffentliche Issues noch Pull Requests.

Teste nur in eigenen lokalen Umgebungen mit erfundenen Daten. Staging und Produktion nutzen dieselbe Datenbank. Sobald fremde Daten sichtbar werden, brich den Test ab. Die Meldung erteilt keine Erlaubnis für weitere Zugriffe.

## Vor einer Änderung

1. Beschreibe im Pull Request den Zweck, die benötigten Rechte und welche Daten die Änderung liest, speichert oder an Dritte sendet. Prüfe auch erzeugten Code. Nenne Quellen und Lizenzen.
2. Erkläre neue Abhängigkeiten, Installationsskripte und Netzwerkzugriffe. Verwende festgelegte Versionen. Änderungen an Freigaben, Arbeitsabläufen und Berechtigungen müssen im Vergleich sichtbar bleiben.
3. Verwende erfundene Beispiele. Prüfe auch Fehlermeldungen, Bildschirmfotos, Testdaten und die gesamte Änderungshistorie auf Geheimnisse. Bei einem versehentlichen Fund sofort vertraulich melden und den betroffenen Zugang sperren oder austauschen lassen.
4. Teste den erlaubten Fall und die Ablehnung bei fehlenden Rechten. Dokumentiere die Tests und einen sicheren Rückweg. Mitwirkende prüfen fremden Code zuerst ohne Zugangsdaten und ohne Verbindung zum laufenden Dienst.

Die Projektverantwortlichen prüfen die Meldung vertraulich, begrenzen mögliche Auswirkungen und testen die Korrektur vor der Freigabe. Bei möglichen Datenschutzverletzungen prüfen sie sofort auch Melde- und Benachrichtigungspflichten. Veröffentliche technische Einzelheiten erst nach Abstimmung über den Schutz der Betroffenen.
