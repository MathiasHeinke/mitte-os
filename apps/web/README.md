# MITTE OS im Browser

Starte die Anwendung über die [Anleitung im Projektordner](../../README.md). Der Browser lädt die Oberfläche und alle benötigten Dateien vom lokalen Dienst.

- [Navigation](navigation.js) merkt sich den Einstieg in eine Detailansicht im Link. Der Parameter `aus` enthält den Rückweg innerhalb der Anwendung.
- [Bearbeitung](bearbeiten.js), [Beiträge](beitraege.js) und [Dokumentation](dokumentation.js) verwalten lokale Entwürfe. Der [Speicher](speicher.js) lädt und sichert bestätigte Änderungen.
- [Beispiele](beispiele.js) liefern den ersten lokalen Datenbestand. [Zugang](zugang.js) verwendet das Profil der angemeldeten Person. Alle Tabs desselben Browserprofils teilen die Sitzung. Lokal führen die [Kontoseiten](../api/website.mjs) von der Website in den Arbeitsbereich. [Staging](../staging/zugang.mjs) hat eine eigene Anmeldung und startet leer.

Die Webversion enthält [Hugeicons](bildzeichen/LIZENZ.md), [Geist](medien/geist-lizenz.txt) und [markdown-it](markdown-it/LICENSE). Die verlinkten Originaltexte beschreiben die jeweiligen Nutzungsrechte.
