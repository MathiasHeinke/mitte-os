// Ein gemeinsamer Eintrag für Changelog und Morgenüberblick. Erst am Tag der
// Veröffentlichung (Berliner Zeit) einen Tag setzen. Ein Ausblick bleibt undatiert.
function versionsbeitraege(beitrag=()=> '') {
  const ersteFassung02=['e99b409ec1841648fa650ca8c19eccc351c84578','christianreber']
  return [
    {version:'0.3',tag:'2026-12-24',kurz:'Passkeys, Ersatzcodes, Bewerbungen, Abstimmungen, Karma, KI-Apps per MCP und Morgenüberblick',eintraege:[
      ['Mit MCP können KI-Apps Aufgaben verwalten, Diskussionen kommentieren und Artikel bearbeiten. <button type="button" data-aktion="mcp-kopieren" title="MCP-Adresse kopieren"><span>https://mitte.de/mcp</span> kopieren</button> · <a href="/os/verbindungen" target="_self">Zugriff verwalten</a>','7e8560f12d7daa57bf4629f3fab2b2b2f1e531a5','christianreber'],
      ['Codex und Claude Code auch lokal per MCP verbinden. <a href="https://github.com/christianreber/mitte-os/tree/main/apps/mcp#lokal-mit-codex-oder-claude-code-einrichten" target="_blank" rel="noopener noreferrer">Anleitung</a> '+beitrag(2),'77ac712d24ec07cd2b1d6f1712dfe693025890ad','shayansal'],
      ['<a href="/os/konto/benachrichtigungen">Morgenüberblick</a> per E-Mail ab 8 Uhr mit neuen Mitgliedern, Themen und Funktionen.','7e8560f12d7daa57bf4629f3fab2b2b2f1e531a5','christianreber'],
      ['Anmeldung per Passkey oder wie bisher mit Passwort und App-Code. '+beitrag(9),'1f6a2568033b09493bcdd6b03446c89566393e16','shayansal'],
      ['Ersatzcodes unter „Mein Konto“ sichern und bei Verlust der Anmelde-App nutzen.','7457fa2802b25ff6d8daf18a03804d78eb47e2c8','christianreber'],
      ['Die Verwaltung kann Bewerbungen prüfen, annehmen oder ablehnen. '+beitrag(8),'0c3bd453a83718a80c239dab90ccfe2a945ee117','shayansal'],
      ['Foto und Profillinks sind bei der Bewerbung freiwillig. Rückfragen lassen sich per Link in der E-Mail beantworten.','7457fa2802b25ff6d8daf18a03804d78eb47e2c8','christianreber'],
      ['Diskussionen und Antworten auf- oder abwerten. Das Karma im Profil zeigt, wie andere deine Beiträge bewerten. '+beitrag(10),null,'peerrich'],
      ['Neue Übersicht auf GitHub zu Rollen und Rechten bei MITTE. '+beitrag(7),'b93a632bdcb2b856112d03de69487d18932d558b','shayansal'],
    ]},
    {version:'0.3',tag:'2026-12-23',kurz:'Mac-App mit automatischen Updates und Benachrichtigungen',eintraege:[
      ['Neue Mac-App für mitte.de mit Mitteilungen. Updates lädt sie automatisch.',['3b52dd03867028d8b21ba801282d51941759bdf5','498b495cb08001776dc07b44c4a6db25cddfc7b1'],'christianreber'],
    ]},
    {version:'0.2',tag:'2026-12-23',kurz:'Gruppenchat, Startseite, Vorstellungsrunde und Mithelfen',eintraege:[
      ['Deine Aufgaben und ungelesenen Hinweise stehen auf der Startseite.',...ersteFassung02],
      ['Die Diskussionsliste zeigt, wer zuletzt geantwortet hat. Ein Klick führt zur ersten ungelesenen Antwort.',...ersteFassung02],
      ['Diskussionen speichern und abonnieren.',...ersteFassung02],
      ['Eigene Kommentare nachträglich bearbeiten.',...ersteFassung02],
      ['Gruppenchats mit mehreren Mitgliedern starten.',...ersteFassung02],
      ['Neue Vorstellungsrunde mit Fragen zum Einstieg.',...ersteFassung02],
      ['„Mithelfen“ zeigt offene Aufgaben mit Zeitaufwand und Ansprechperson.',...ersteFassung02],
      ['Tages- und Wochenrückblick per E-Mail. Die Einstellungen sind in jeder Mail verlinkt.',...ersteFassung02],
      ['Rote Hinweise für ungelesene Nachrichten und neue Versionen.',...ersteFassung02],
    ]}
  ]
}
if (typeof module!=='undefined') module.exports=versionsbeitraege
