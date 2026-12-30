# Projektgespräche · lokale MITTE-Probe

**Einstieg:** `node apps/ki/start.mjs --projektprobe` aus der Arbeitskopie mit den vorhandenen Desktop-Abhängigkeiten. Der ungepackte MITTE-Client verwendet ausschließlich die lokale Testinstallation unter `daten/projektprobe/`. Beim ersten Start entstehen zwei fiktive Profile und ein Beispielprojekt. Spätere Starts behalten den Stand. Mit der App endet der lokale Dienst.

## In einer Minute ausprobieren

1. Links „MITTE OS · Lokal“ wählen. Die zweite Spalte zeigt die offenen Gespräche des Projekts. Das Team „Produkt & Entwicklung“ führt über seine Projektliste zum gleichen Ort.
2. In der zweiten Spalte „Kontomenü“ und „Was gehört ins Profilmenü?“ über die Pfeile ein- und ausklappen. Der offene Verlauf bleibt rechts stehen. Der Text neben dem Pfeil öffnet den ganzen Thread. Die Pfeile merken ihren Zustand pro Profil im Tab.
3. Über das **Plus neben einem Thread** einen leeren Unterchat anlegen. Der **Stift** neben dem Namen oder in der Kopfzeile benennt ihn um. Wer den Thread oder den Unterchat erstellt hat, darf ihn umbenennen. Namen sind im selben Thread eindeutig. Aus einem vorhandenen Beitrag lässt sich ebenfalls ein benannter Unterchat starten.
4. Zwischen „Profilbild und Name“ und „Abmeldung“ wechseln. Der Entwurf bleibt im jeweiligen Zweig. Über MIT-16 zur Aufgabe gehen und „Zum Unterchat“ wählen. „Aufgabe erstellen“ fügt eine weitere Aufgabe hinzu. Das Plus im Projektkopf legt einen Thread an.
5. Oben über das **Profilbild mit Plus** nach Mitgliedern suchen, auswählen und hinzufügen. Die Beteiligtenliste gehört zum gerade geöffneten Thread oder Unterchat. Sie ändert keine Leserechte, verschickt keine Einladungen und macht den Unterchat nicht privat.
6. Im Schreibfeld **@** tippen oder anklicken und die Auswahl mit den Pfeiltasten und Enter bestätigen. Personen sind Profilverweise. EVE, Codex und Gemini sind nicht verbundene Agentenmarkierungen, keine Konten. Keine Werkzeug- oder Modellaufrufe.
7. Unter 961 Pixeln wandert der Baum in die Hauptnavigation. Auf dem Telefon öffnet die Schaltfläche für die Seitenleiste den Baum.

## Welche Daten gehören zusammen?

- Die vorhandene Gruppe ist ein Team, kein privater Gruppenchat. Team → Projekt → benannter Abschnitt → Projektfrage → Antwortzweig → Aufgabe. Leere Abschnitte haben noch keine eigene Identität. Der Name steht lokal an der Frage (`abschnitt`). Fragen ohne Namen bleiben erreichbar.
- Einträge unter `frage.unterchats` speichern Namen, Urheber und ggf. Beteiligte. Bestehende Zweige behalten ihre Beitragsnummer, neue leere Unterchats erhalten eine eigene Kennung. Nachrichten verwenden diese Kennung oder den unveränderlichen Verweis `antwortAuf`. Umbenennen verändert keine Links. Geschwister bleiben außerhalb. Die gefilterte Ansicht quittiert nicht die gesamte Diskussion als gelesen.
- Die Aufgabe behält `frage` und ergänzt lokal `unterchat`. Der lokale Dienst prüft Ursprung, Projekt, Ersteller bei Anlage und unveränderte Zuordnung. Kein zweiter Nachrichtenbestand, keine privaten Nachrichten, keine Migration der gemeinsamen Datenbank. Der lokale Vollstand ist keine produktionsreife Berechtigungsgrenze.
- Der Prototyp basiert auf dem Kopf von [PR 56](https://github.com/christianreber/mitte-os/pull/56) (5c494de). Er ist kein Abgleich mit dem aktuellen Staging. [PR 59](https://github.com/christianreber/mitte-os/pull/59) behandelt Beschlüsse, [PR 112](https://github.com/christianreber/mitte-os/pull/112) den Messenger, [PR 120](https://github.com/christianreber/mitte-os/pull/120) einen Bot für Gruppengespräche und Diskussionen. Keine dieser Arbeiten wird hier übernommen.
- Orientierung: [Type – Channels](https://docs.type.com/spaces/channels/) und [Threads](https://docs.type.com/collaboration/threads/). Die beiden linken Spalten folgen dem beschriebenen Wechsel zwischen Projekt, Abschnitt und Gespräch. Kein Nachbau eines belegten historischen Bildschirmfotos. Keine weitere Spalte für Artefakte.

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

**Prüfbefehle:** `node --test tests/unterchat.test.mjs tests/navigation.test.mjs tests/kommentare.test.mjs tests/persoenlich.test.mjs` und `node tests/unterchat-browser.mjs`. Geprüft werden auch getrennte Entwürfe, Wiederanlauf nach Netzunterbrechung, serverseitig abgeleitete Rechte und die Rückkehr zur richtigen Aufgabe. Safari, Altclient mit neuen Daten und der gemeinsame Betrieb sind nicht abgenommen.
