# Rechte und Verantwortung

[Zur Architektur](../README.md) · [Beta betreiben](staging.md)

Diese Übersicht beschreibt, was der veröffentlichte Dienst heute zulässt. Maßgeblich sind die [Regeln auf dem Server](../apps/staging/regeln.mjs). Der [lokale Dienst](../apps/api/README.md) setzt sie noch nicht durch.

## Rollen

MITTE OS kennt zwei Rollen:

- **Mitglied** ist, wer ein aktives Konto hat.
- **Verwaltung** ist ein zusätzliches Recht am Konto. Der [erste Start](../apps/staging/start.mjs) vergibt es an die Adresse aus `MITTE_STAGING_VERWALTUNG`. In der Anwendung lässt es sich weder vergeben noch entziehen.

**Verantwortlich** ist keine eigene Rolle. Der Name im Projekt zeigt, wer sich kümmert, gibt aber kein Recht zum Bearbeiten. Dafür zählt, wer im Team ist.

## Wer darf was?

| Handlung | Mitglied | Verwaltung |
| --- | --- | --- |
| Mitglieder einladen | Ja. Eigene offene Einladungen auch erneut | Ja. Offene Einladungen anderer auch erneut |
| Konten sperren und wieder freigeben | Nein | Ja, außer dem eigenen |
| Team ändern | Nur im eigenen Team | Ja |
| Projekt mit Team bearbeiten | Nur im Team | Ja |
| Projekt ohne Team bearbeiten | Nur, wer es erstellt hat | Ja |
| Projekt aus einem Team nehmen oder einem anderen geben | Nein | Ja |
| Aufgaben bearbeiten | Ja, alle | Ja, alle |
| Diskussion abschließen oder wieder öffnen | Nur, wer sie eröffnet hat | Ja |
| Entscheidung festhalten oder wieder öffnen | Nein | Ja. Zum Festhalten gehört eine Begründung |

Vorstellungen lassen sich nicht abschließen. Eine festgehaltene Entscheidung lässt sich nur ändern, indem die Verwaltung sie wieder öffnet und neu festhält. Der bisherige Stand bleibt im Verlauf.

Einladungen und Sperren prüft der [Zugang](../apps/staging/zugang.mjs), alles andere prüfen die [Regeln](../apps/staging/regeln.mjs).

## Verantwortung übertragen und zurückgeben

**Projekte.** Wer ein Projekt bearbeiten darf, kann jedes aktive Mitglied als verantwortlich eintragen. Eine Zustimmung ist nicht nötig. Zum Zurückgeben wählst du „Noch offen“. Das Projekt wechselt dann auf „Geplant“, weil jeder andere Status ein Team und eine verantwortliche Person braucht.

**Ohne Teammitgliedschaft.** Bist du verantwortlich, aber nicht im Team, kannst du das Projekt weder bearbeiten noch die Verantwortung zurückgeben. Bitte jemanden aus dem Team oder die Verwaltung darum. Bei einem Projekt ohne Team hilft die Person, die es erstellt hat, oder die Verwaltung.

**Aufgaben.** Alle Mitglieder können Aufgaben übernehmen, weitergeben und wieder abgeben.

**Gesperrte Konten.** Wird ein Konto gesperrt, bleibt der Name in Projekten, Aufgaben und Teams stehen. Das Team kann ein Projekt an eine andere Person übertragen. Hat das Projekt kein Team und ist das Konto der Person gesperrt, die es erstellt hat, kann nur die Verwaltung es bearbeiten.
