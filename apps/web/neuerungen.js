// Ein gemeinsamer Eintrag für Changelog und Morgenüberblick. Erst am Tag der
// Veröffentlichung (Berliner Zeit) einen Tag setzen. Ein Ausblick bleibt undatiert.
function versionsbeitraege(beitrag=()=> '') {
  const ersteFassung02=['e99b409ec1841648fa650ca8c19eccc351c84578','christianreber']
  return [
    {version:'0.3',tag:'2026-12-24',kurz:'Passkeys, Ersatzcodes, Bewerbungen, Abstimmungen, Karma, KI-Apps per MCP und Morgenüberblick',eintraege:[
      ['Du kannst dich freiwillig mit einem Passkey anmelden. Passwort und App-Code funktionieren weiterhin. '+beitrag(9),'1f6a2568033b09493bcdd6b03446c89566393e16','shayansal'],
      ['Unter „Mein Konto“ kannst du Ersatzcodes für den Fall sichern, dass du den Zugang zu deiner App verlierst.','7457fa2802b25ff6d8daf18a03804d78eb47e2c8','christianreber'],
      ['Die Verwaltung kann Bewerbungen vom Eingang bis zur Zu- oder Absage bearbeiten. '+beitrag(8),'0c3bd453a83718a80c239dab90ccfe2a945ee117','shayansal'],
      ['Im Bewerbungsformular sind Foto und Profilverweise freiwillig. Rückfragen lassen sich über einen persönlichen Link in der E-Mail beantworten.','7457fa2802b25ff6d8daf18a03804d78eb47e2c8','christianreber'],
      ['Du kannst Codex und Claude Code lokal über die Schnittstelle MCP mit MITTE OS verbinden. Der Zugriff ist zunächst auf das Lesen beschränkt. '+beitrag(2),'77ac712d24ec07cd2b1d6f1712dfe693025890ad','shayansal'],
      ['Unter „Mein Konto“ kannst du <a href="/os/verbindungen" target="_self">KI-Apps per Link verbinden</a>. Schreibzugriff und private Nachrichten gibst du einzeln frei.','7e8560f12d7daa57bf4629f3fab2b2b2f1e531a5','christianreber'],
      ['Auf Wunsch zeigt dir der <a href="/os/konto/benachrichtigungen">Morgenüberblick</a> ab 8 Uhr per E-Mail neue Mitglieder, Vorstellungen, Diskussionen und Funktionen vom Vortag.','7e8560f12d7daa57bf4629f3fab2b2b2f1e531a5','christianreber'],
      ['Eine Übersicht im Repository erklärt, wer welche Rechte und Aufgaben bei MITTE hat. '+beitrag(7),'b93a632bdcb2b856112d03de69487d18932d558b','shayansal'],
      ['Du kannst Diskussionen und Antworten auf- oder abwerten. Im Profil zeigt Karma, wie andere deine Beiträge bewerten. '+beitrag(10),null,'peerrich'],
    ]},
    {version:'0.3',tag:'2026-12-23',kurz:'Mac-App mit automatischen Updates und Benachrichtigungen',eintraege:[
      ['Die Mac-App zeigt ungelesene Nachrichten im Dock, meldet neue Nachrichten und lädt Updates automatisch.','3b52dd03867028d8b21ba801282d51941759bdf5','christianreber'],
      ['Die Desktop-App lädt eine neue Oberfläche automatisch, sobald keine ungespeicherten Eingaben mehr offen sind.','498b495cb08001776dc07b44c4a6db25cddfc7b1','christianreber'],
    ]},
    {version:'0.2',tag:'2026-12-23',kurz:'Gruppenchat, Startseite, Vorstellungsrunde und Mithelfen',eintraege:[
      ['Auf der Startseite erscheinen deine Aufgaben und ungelesene Hinweise.',...ersteFassung02],
      ['Die Diskussionsliste zeigt, wer zuletzt geantwortet hat. Ein Klick öffnet die erste ungelesene Antwort.',...ersteFassung02],
      ['Du kannst Diskussionen speichern und abonnieren.',...ersteFassung02],
      ['Eigene Kommentare lassen sich nachträglich bearbeiten.',...ersteFassung02],
      ['Unter „Nachrichten“ kannst du mehrere Personen für einen Gruppenchat auswählen.',...ersteFassung02],
      ['Fragen zur Zukunft unserer Gesellschaft helfen dir, dich bei MITTE vorzustellen.',...ersteFassung02],
      ['Unter „Mithelfen“ findest du Aufgaben mit Zeitaufwand und Ansprechperson.',...ersteFassung02],
      ['Tages- und Wochenrückblick sind voreingestellt. Ein Link in der E-Mail führt zu den Einstellungen.',...ersteFassung02],
      ['Ungelesene Nachrichten und neue Versionen sind rot markiert.',...ersteFassung02],
    ]}
  ]
}
if (typeof module!=='undefined') module.exports=versionsbeitraege
