# Projektgespräche · lokale MITTE-Probe

**Einstieg:** `node apps/ki/start.mjs --projektprobe` aus der Arbeitskopie mit den vorhandenen Desktop-Abhängigkeiten. Der ungepackte MITTE-Client verwendet ausschließlich die lokale Testinstallation unter `daten/projektprobe/`. Beim ersten Start entstehen zwei fiktive Profile und ein Beispielprojekt. Spätere Starts behalten den Stand. Mit der App endet der lokale Dienst.

## Wo fange ich an?

| Wenn ich … | gehe ich zu … | Dort bleibt … |
| --- | --- | --- |
| eine Idee mit allen klären möchte | Diskussionen | die offene Frage mit Argumenten und ggf. Beschluss |
| ein Ergebnis erarbeiten möchte | Projekte | die Struktur aus Abschnitten, Threads, Unterchats und Aufgaben |
| mit bestimmten Menschen sprechen möchte | Teams | der Teamchat und die Termine, zu denen ich eingeladen bin |
| unter vier Augen schreiben möchte | Nachrichten | der persönliche Verlauf, getrennt vom Teamchat |

**Diskussion → Projekt:** „Projekt daraus erstellen“ öffnet den Projekteditor mit einem Titelvorschlag. Erst Speichern legt das Projekt an. Die Beiträge bleiben in der Diskussion, das Projekt verlinkt auf sie zurück. Ein Projekt kann ebenso ohne Diskussion beginnen. Ein Team kann mehrere Projekte betreuen, ein Projekt zunächst auch ohne Team starten.

**Projekte organisieren:** „Abschnitt anlegen“ unter dem aufgeklappten Projektnamen funktioniert auch ohne einen einzigen Thread. Mit dem Stift am Abschnitt änderst du seinen Namen, mit dem Plus startest du dort einen Thread. Ziehe einen Thread auf einen Abschnitt und einen Unterchat auf einen anderen Thread. Die Markierung zeigt das Ziel. Innerhalb einer Ebene lässt sich die Reihenfolge durch Ablegen über oder unter einer Zeile ändern. Rechtsklick oder Umschalt+F10 öffnet die Zielauswahl. Der Wechsel ist auf dasselbe Projekt begrenzt.

**Teams:** „Teamchat“ öffnet eine eigene Unterhaltung, nicht die Direktnachrichten mit denselben Personen. „Termin planen“ wählt die aktiven Teammitglieder vor. Du kannst einen festen Termin oder eine Terminfindung mit Ort oder eigenem Videolink anlegen. Nur Eingeladene sehen den Termin. Bei einem Videolink erscheint der Beitritt ab 15 Minuten vor Beginn. Kein externer Dienst wurde eingerichtet oder angerufen.

## In der lokalen App ausprobieren

1. Unter „Projekte“ den Pfeil neben „MITTE OS · Lokal“ anklicken. Der Baum öffnet sich direkt unter dem Namen, ohne das Gespräch zu wechseln. Der Projektname selbst öffnet die Projektübersicht. Das Team „Produkt & Entwicklung“ führt über seine Projektliste zum gleichen Ort.
2. Im aufgeklappten Projekt „Kontomenü“ und „Was gehört ins Profilmenü?“ über die Pfeile ein- und ausklappen. Der offene Verlauf bleibt rechts stehen. Der Text neben dem Pfeil öffnet den ganzen Thread. Die Pfeile merken ihren Zustand pro Profil im Tab.
3. Über das **Plus neben einem Thread** einen leeren Unterchat anlegen. Der **Stift** neben dem Namen oder in der Kopfzeile benennt ihn um. Wer den Thread oder den Unterchat erstellt hat, darf ihn umbenennen. Namen sind im selben Thread eindeutig. Aus einem vorhandenen Beitrag lässt sich ebenfalls ein benannter Unterchat starten.
4. Zwischen „Profilbild und Name“ und „Abmeldung“ wechseln. Der Entwurf bleibt im jeweiligen Zweig. Über MIT-16 zur Aufgabe gehen und „Zum Unterchat“ wählen. „Aufgabe erstellen“ fügt eine weitere Aufgabe hinzu. Das Sprechblasensymbol neben „Abschnitt anlegen“ startet einen neuen Thread.
5. Oben über das **Profilbild mit Plus** nach Mitgliedern suchen, auswählen und hinzufügen. Die Beteiligtenliste gehört zum gerade geöffneten Thread oder Unterchat. Sie ändert keine Leserechte, verschickt keine Einladungen und macht den Unterchat nicht privat.
6. Im Schreibfeld **@** tippen oder anklicken und die Auswahl mit den Pfeiltasten und Enter bestätigen. Personen sind Profilverweise. EVE, Codex und Gemini sind nicht verbundene Agentenmarkierungen, keine Konten. Keine Werkzeug- oder Modellaufrufe.
7. Auch auf dem Telefon gibt es nur eine Seitenleiste. Das Menü öffnet dieselbe Projektliste; erst die Auswahl eines Ziels schließt sie.

## Welche Daten gehören zusammen?

- Das Projekt speichert unter `kanalplan` die Abschnitte mit stabiler Kennung, die Reihenfolge und die Zuordnung der Threads und Unterchats. Vorhandene Zuordnungen aus `frage.abschnitt` werden beim ersten Einordnen berücksichtigt. Ein Abschnitt kann leer sein.
- Beim Verschieben eines Unterchats folgen ihm sein Verlauf und die verknüpften Aufgaben. Er ist im Zielthread erreichbar. Der ursprüngliche Thread bleibt der technische Speicherort der Beiträge und kann sie weiterhin anzeigen. „Zum Ursprung“ und alte Direktlinks bleiben gültig. Verschieben ist keine Änderung des Leserkreises oder Übertragung von Rechten. Für einen späteren gemeinsamen Betrieb müssen neue Antworten, Benachrichtigungen und Archivierung auch bei geändertem Ziel eindeutig geregelt werden.
- Im Teamchat wird pro Nachricht die aktive Empfängerliste festgehalten. Ein neues Teammitglied erhält keine älteren Nachrichten. Der lokale MCP gibt Teamnachrichten nicht als Direkt- oder Gruppennachrichten aus. Die Webfreigaben bleiben unverändert.
- Einträge unter `frage.unterchats` speichern Namen, Urheber und ggf. Beteiligte. Bestehende Zweige behalten ihre Beitragsnummer, neue leere Unterchats erhalten eine eigene Kennung. Nachrichten verwenden diese Kennung oder den unveränderlichen Verweis `antwortAuf`. Umbenennen verändert keine Links. Geschwister bleiben außerhalb. Die gefilterte Ansicht quittiert nicht die gesamte Diskussion als gelesen.
- Die Aufgabe behält `frage` und ergänzt lokal `unterchat`. Der lokale Dienst prüft Ursprung, Projekt, Ersteller bei Anlage und unveränderte Zuordnung. Kein zweiter Nachrichtenbestand, keine privaten Nachrichten, keine Migration der gemeinsamen Datenbank. Der lokale Vollstand ist keine produktionsreife Berechtigungsgrenze.
- Der Prototyp basiert auf dem Kopf von [PR 56](https://github.com/christianreber/mitte-os/pull/56) (5c494de). Er ist kein Abgleich mit dem aktuellen Staging. [PR 59](https://github.com/christianreber/mitte-os/pull/59) behandelt Beschlüsse, [PR 112](https://github.com/christianreber/mitte-os/pull/112) den Messenger, [PR 120](https://github.com/christianreber/mitte-os/pull/120) einen Bot für Gruppengespräche und Diskussionen. Keine dieser Arbeiten wird hier übernommen.
- Orientierung: [Type – Channels](https://docs.type.com/spaces/channels/) und [Threads](https://docs.type.com/collaboration/threads/). Projekt, Abschnitt und Gespräch sind in einer einzigen Seitenleiste verschachtelt. Kein Nachbau eines belegten historischen Bildschirmfotos. Keine weitere Spalte für Artefakte.

## Nächster Schritt: @-Assistent, nur Konzept

Beispiel: „@Mitte Prüfe den Fallback ohne Foto in MIT-16.“ Die Eingabe allein löst **keinen** Zugriff aus. Die Probe startet ohne Modellwerkbank und ohne MCP-Anschluss. Erwähnungen bleiben Text bzw. die bestehenden Verweise.

1. Vor dem Aufruf zeigt MITTE die ausgewählten Beiträge des Zweigs, die verknüpfte Aufgabe, erlaubte Dateien, das Ziel und die Empfänger. Der Nutzer kann die Auswahl verkleinern oder abbrechen. Keine Nachbarzweige, Direktnachrichten, persönlichen KI-Verläufe oder automatisch nachgeladenen Links.
2. Erst nach Klärung der Rechte: Serverseitig Identität, Projekt, Thread, Zweig und Aufgabenmitgliedschaft prüfen. Erlaubt ist nur die Schnittmenge aus Nutzerrechten, Bereichsfreigabe und expliziter Werkzeugfreigabe. Ein Abschnittsname ist keine Berechtigung. Fehlende oder widerrufene Rechte stoppen jeden Lese- und Schreibschritt. Kein dauerndes Mitlesen.
3. Für eine konkrete Fassung an die [bestehenden MCP-Werkzeuge](../apps/mcp/README.md#vorschläge-zu-aufgaben) anschließen: Aufgabenstand und Empfänger über `vorschlaege_lesen`, exakten Commit und Diff über `fassung_lesen`. Ein Gespräch ist kein Git-Zweig. Der Entwurf referenziert Thread, Ausgangsbeitrag, Aufgabenstand, Basis-Commit und Vorschlagsfassung. Keine pauschale Lesefreigabe für einen vollständigen Thread.
4. Vorschau und Änderungen an genau diesen Stand binden. Mensch prüft Diff, Vorschau, Empfänger und Ziel. Bei neuer Fassung, geändertem Empfängerkreis oder Widerruf verfällt die Bestätigung. Erst ausdrücklich bestätigt über `vorschlag_einreichen` bzw. `fassung_kommentieren` teilen. Auswahl ist weder Merge noch Veröffentlichung.
5. Lokaler und webbasierter MCP bleiben jetzt ohne zusätzliche Werkzeuge, Felder oder Rechte. Die vorhandene allgemeine Diskussionsansicht ist kein Zweigfilter. Ein späterer begrenzter Lesezugang braucht einen eigenen serverseitig geprüften Vertrag.

## Aufgabenvorschlag für Shayan · nicht zugewiesen

**Titel:** Bereichsgrenzen für einen erwähnten Assistenten am Beispiel MIT-16 nachweisen.

**Ergebnis:** Kleine Rechte-Matrix und ausführbarer Test mit fiktiven Konten. Ein Mitglied darf den ausgewählten Profilbild-Zweig und eine festgelegte Fassung lesen, aber weder den Abmelde-Zweig noch private Nachrichten. Eine Person mit Threadzugang ohne Vorschlagsrecht sieht keine Fassung. Nach Entzug oder Wechsel des Commits schlägt die alte Freigabe fehl. Ohne Bestätigung entstehen weder Nachricht noch Git-Fassung. Vor der Umsetzung mit PR 120 abgleichen. Keine echten Konten, Modelle oder Veröffentlichungen.

**Prüfbefehle:** `node --test tests/kanalplan.test.mjs`, `node tests/kanalplan-browser.mjs`, `node --test tests/unterchat.test.mjs tests/navigation.test.mjs tests/kommentare.test.mjs tests/persoenlich.test.mjs` und `node tests/unterchat-browser.mjs`. Geprüft werden auch getrennte Entwürfe, Wiederanlauf nach Netzunterbrechung, serverseitig abgeleitete Rechte und die Rückkehr zur richtigen Aufgabe. Safari, Altclient mit neuen Daten und der gemeinsame Betrieb sind nicht abgenommen.
