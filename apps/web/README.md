# MITTE OS im Browser

Starte die Anwendung über die [Anleitung im Projektordner](../../README.md). Der Browser lädt die Oberfläche und alle benötigten Dateien vom lokalen Dienst.

- Die [Befehlspalette](befehle.js) sammelt die Einträge aus dem geladenen Arbeitsbereich. Die [Wortsuche](wortsuche.js) vergleicht die Suchbegriffe, sortiert die Treffer und bestimmt die Auszüge.
- [Navigation](navigation.js) merkt sich den Einstieg in eine Detailansicht im Link. Der Parameter `aus` enthält den Rückweg innerhalb der Anwendung.
- „Mitte App laden“ verwendet [feste Browserlinks](../api/app-download.mjs) unter `/os/download/`. Die Versionsangaben stammen von `/os/download/stand`. Die vier Prozessorlinks funktionieren auch ohne diese Anzeige. Die Downloadseite startet die Übertragung direkt von GitHub und bietet einen erneuten Versuch an. Die Dateien werden nicht über den Webdienst übertragen.
- [Bearbeitung](bearbeiten.js), [Beiträge](beitraege.js) und [Dokumentation](dokumentation.js) verwalten lokale Entwürfe. Der [Speicher](speicher.js) lädt und sichert bestätigte Änderungen.
- [Anrufe](anrufe.js) zeigen eingehende direkte Anrufe und öffnen die [Raumseite](konferenz.js) in einem eigenen Tab. Die Desktop-App erkennt einen Anruf am Merkmal `data-anruf` der Seite.
- [Verweise](verweise.js) enthalten die Suche nach `@` und zeigen zu jedem Verweis den aktuellen Namen oder Titel. Das Format im Text beschreibt die [Dokumentation zu Benachrichtigungen](../../dokumentation/staging.md#verweise-mit-).
- [Beispiele](beispiele.js) liefern den ersten lokalen Datenbestand. [Zugang](zugang.js) verwendet das Profil der angemeldeten Person und enthält das Formular dafür. Das Profil eines Mitglieds liegt unter `/os/mitglieder/{Kontonummer}`. Der Link gilt auch nach einer Namensänderung. Alle Tabs desselben Browserprofils teilen die Sitzung. Lokal führen die [Kontoseiten](../api/website.mjs) von der Website in den Arbeitsbereich. [Staging](../staging/zugang.mjs) hat eine eigene Anmeldung und startet leer.

Die Webversion enthält [Hugeicons](bildzeichen/LIZENZ.md), [Geist](medien/geist-lizenz.txt) und [markdown-it](markdown-it/LICENSE). Die verlinkten Originaltexte beschreiben die jeweiligen Nutzungsrechte.
