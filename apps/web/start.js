function mitmachen() {
  const faehigkeiten=(mitgliedskonto(profil().name)?.beitrag||'').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>=3)
  const passt=a=>a.hilfe.faehigkeiten.toLowerCase().split(/[^\p{L}\p{N}]+/u).some(w=>faehigkeiten.includes(w))
  return aufgaben.filter(a=>a.hilfe && !a.fertig)
    .sort((a,b)=>passt(b)-passt(a) || Number(b.hilfe.einstieg)-Number(a.hilfe.einstieg) || b.hilfe.zeit-a.hilfe.zeit)
}
function kontaktdaten(h) {
  const wer=mitgliedskonto(h.kontakt)
  const angaben=[h.faehigkeiten,h.aufwand,h.einstieg?'Für den Einstieg geeignet':''].filter(Boolean).map(text)
  if (wer?.konto) angaben.push(`<a class="textlink" href="/os/mitglieder/${wer.konto}">${text(wer.name)}</a>`)
  else if (h.kontakt) angaben.push(text(h.kontakt))
  return angaben.join(' · ')
}

function hilfegesuche(liste) {
  if (!liste.length) return '<p class="leer">Gerade sucht niemand Unterstützung. <a class="textlink" href="/os/aufgaben/offen">Alle offenen Aufgaben ansehen</a></p>'
  return `<div class="liste">${liste.map(a=>{
    const h=a.hilfe
    const details=[h.faehigkeiten,h.aufwand,h.einstieg?'Für den Einstieg geeignet':''].filter(Boolean).map(text)
    if (a.projekt) details.unshift(projektname(a.projekt))
    return `<a class="reihe" href="/os/${ausListe('aufgabe/'+a.id)}">
      ${standSymbol(a.status==='arbeit'?0:1)}<span class="beschreibung"><strong>${text(a.titel)}</strong>
      <small>${details.join(' · ')||'Unterstützung gesucht'}</small></span>
      ${h.kontakt?`<span title="Kontakt · ${text(h.kontakt)}">${bild(h.kontakt)}</span>`:icon('rechts',16)}</a>`
  }).join('')}</div>`
}

function eingang(gruppen) {
  if (!gruppen.size) return ''
  // Ein Titel pro Thema. Jeder Hinweis behält sein eigenes Sprungziel und seinen Lesestand.
  function gruppe([neu,...aelter]) {
    const weitere=aelter.length===1?'Ein weiterer Hinweis':aelter.length+' weitere Hinweise'
    return `<div>${hinweisliste([neu],'start')}
      ${aelter.length?`<details><summary>${weitere}</summary>${hinweisliste(aelter,'start',false)}</details>`:''}</div>`
  }
  const zeilen=[...gruppen.values()].map(gruppe)
  const rest=zeilen.length-3
  return `<section class="eingang">
    ${abschnitt('Posteingang',knopf('post-lesen','Alle als gelesen markieren','','weiter'))}
    <div class="liste">${zeilen.slice(0,3).join('')}</div>
    ${rest>0?`<details><summary>${rest===1?'Ein weiteres Thema':rest+' weitere Themen'}</summary>
      <div class="liste">${zeilen.slice(3).join('')}</div></details>`:''}
  </section>`
}

function startseite() {
  const vorname=text(profil().name.trim().split(/\s+/)[0])
  const begruessung=willkommensbereich()
  const post=new Map()
  for (const h of neuePost()) {
    const ziel=h.ziel.split('?')[0]
    if (!post.has(ziel)) post.set(ziel,[])
    post.get(ziel).push(h)
  }
  const gezeigt=new Set([...post.keys()].slice(0,3))
  const eigene=meineAufgaben().filter(a=>!gezeigt.has('aufgabe/'+a.id))
    .sort((a,b)=>statusRang[a.status]-statusRang[b.status]).slice(0,3)
  for (const a of eigene) gezeigt.add('aufgabe/'+a.id)
  const themen=offene().filter(f=>!gezeigt.has('frage/'+f.id))
  const aktuell=themen.filter(f=>!f.vorstellung)
  const fragen=aktuell.slice(0,4)
  const still=aktuell.find(f=>!f.beitraege.length && f.person!==profil().name)
  if (still && !fragen.includes(still)) fragen.push(still)
  const hilfe=mitmachen().filter(a=>!gezeigt.has('aufgabe/'+a.id)).slice(0,4)
  const vorstellungen=themen.filter(f=>f.vorstellung).slice(0,2)
  const link=(titel,ziel)=>`<a href="/os/${ziel}" class="weiter">${titel}${icon('rechts',14)}</a>`
  return kopf(begruessung?'Willkommen, '+vorname:'Hallo, '+vorname)+begruessung+
    `<div class="startinhalt">
      ${eigene.length?`<section>${abschnitt('Meine Aufgaben',link('Alle ansehen','aufgaben/meine'))}
        ${aufgabenliste(eigene)}</section>`:''}
      ${eingang(post)}
      ${fragen.length || !offene().some(f=>!f.vorstellung)?`<section>${abschnitt('Aktuelle Diskussionen',link('Alle ansehen','fragen'))}
        ${fragen.length?fragenliste(fragen):'<a class="weiter" href="/os/frage/neu?aus=start">Die erste Frage stellen →</a>'}
      </section>`:''}
      <section>${abschnitt('Hier kannst du mithelfen',link('Aufgaben','aufgaben/mithelfen'))}
        ${hilfe.length?hilfegesuche(hilfe):'<a href="/os/aufgaben/offen" class="weiter">Offene Aufgaben entdecken →</a>'}
      </section>
      ${vorstellungen.length?`<section>${abschnitt('Neu bei MITTE',link('Vorstellungen','fragen/vorstellungen'))}
        ${fragenliste(vorstellungen,'','vorstellungen')}</section>`:''}
    </div>`
}

// Nur veröffentlichte Videos eintragen.
const versionsfilme=new Map([
  ['0.2',{id:'OHd31crdyTs',titel:'5 neue Features für eine agentische Zukunft'}],
  ['0.1',{id:'zm8bHanrgQ0',titel:'Das Betriebssystem für moderne Demokratie'}]
])

// Die Zuordnung folgt dem ursprünglichen Beitrag auf GitHub, auch bei späterer Übernahme.
const mitwirkende={
  christianreber:{name:'Christian Reber'},
  peerrich:{name:'Peer Richelsen',profilname:'Peer',gitNameAnzeigen:true},
  shayansal:{name:'Schayan Salehi',profilname:'Shayan Salehi'}
}

function beitragsbild(kennung) {
  const zuordnung=mitwirkende[kennung]
  if (!zuordnung) return '<span class="vorschauzeichen"><img src="/os/medien/zeichen.webp" alt="MITTE OS · Vorschau"></span>'
  const github='https://github.com/'+kennung
  // Git und MITTE können unterschiedliche Schreibweisen verwenden. Nur ausdrücklich
  // zugeordnete Namen berücksichtigen, nie ähnlich klingende oder beliebige Profillinks.
  const person=(zuordnung.profilname && mitgliedskonto(zuordnung.profilname)) || mitgliedskonto(zuordnung.name)
  const profil=person?.kontakt?.github?.toLowerCase().replace(/\/$/,'')
  const passt=person && (!profil || profil===github)
  const name=passt && !zuordnung.gitNameAnzeigen?person.name:zuordnung.name
  const foto=passt && person.foto
  const motiv=foto?bild(person.name):`<span class="person" aria-hidden="true">${text(name[0])}</span>`
  return `<a class="mitwirkend" href="${github}" target="_blank" rel="noopener noreferrer"
    aria-label="${text(name)} auf GitHub">${motiv}<span>${text(name)}</span></a>`
}

function neuigkeiten() {
  const basis='https://github.com/christianreber/mitte-os/'
  const vorher='d18e3aeb54b4926d1ae8f5a869383a6bf3e55b7b'
  const stand=document.documentElement?.dataset.stand
  const link=(pfad,label,titel)=>`<a href="${basis}${pfad}" target="_blank" rel="noopener noreferrer" aria-label="${titel}">${label}${icon('pfeil',12)}</a>`
  const vergleich=/^[a-f0-9]{40}$/.test(stand) && stand!==vorher
    ?link('compare/'+vorher+'...'+stand,'Commits auf GitHub','Alle Änderungen seit v0.1 auf GitHub'):''
  function punkte(eintraege) {
    return eintraege.map(([inhalt,commit,kennung])=>{
      const kurz=commit?.slice(0,7)
      return `<li>${beitragsbild(kennung)}<span>${inhalt}${commit?' '+link('commit/'+commit,kurz,'Commit '+kurz+' auf GitHub'):''}</span></li>`
    }).join('')
  }
  function version(nummer,eintraege,verweis='') {
    const film=versionsfilme.get(nummer)
    const titel='v'+nummer
    const youtube=film?`<a href="https://www.youtube.com/watch?v=${film.id}" rel="noopener noreferrer" target="_blank">Auf YouTube ansehen ${icon('pfeil',13)}</a>`:''
    const player=film?`<iframe title="MITTE OS v${nummer} – ${text(film.titel)}"
      src="https://www.youtube-nocookie.com/embed/${film.id}?playsinline=1&amp;rel=0&amp;hl=de"
      allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen
      referrerpolicy="strict-origin-when-cross-origin"></iframe>`:''
    return `<section><h2>${titel}${verweis}${youtube}</h2>${player}<ul role="list">${punkte(eintraege)}</ul></section>`
  }
  // Einzelne Änderungen sind bereits verfügbar. Die Versionsmeldung bleibt bis zur Freigabe bei v0.2.
  const beitrag=nummer=>link('pull/'+nummer,'PR #'+nummer,'Pull Request #'+nummer+' auf GitHub')
  const ausblick=`<section class="ausblick">
    <h2>v0.3 <span>In Entwicklung</span></h2>
    <ul role="list">${punkte([
      ['Du kannst dich freiwillig mit einem Passkey anmelden. Passwort und App-Code funktionieren weiterhin. '+beitrag(9),'1f6a2568033b09493bcdd6b03446c89566393e16','shayansal'],
      ['Unter „Mein Konto“ kannst du Ersatzcodes für den Fall sichern, dass du den Zugang zu deiner App verlierst.','7457fa2802b25ff6d8daf18a03804d78eb47e2c8','christianreber'],
      ['Die Verwaltung kann Bewerbungen vom Eingang bis zur Zu- oder Absage bearbeiten. '+beitrag(8),'0c3bd453a83718a80c239dab90ccfe2a945ee117','shayansal'],
      ['Im Bewerbungsformular sind Foto und Profilverweise freiwillig. Rückfragen lassen sich über einen persönlichen Link in der E-Mail beantworten.','7457fa2802b25ff6d8daf18a03804d78eb47e2c8','christianreber'],
      ['Du kannst Codex und Claude Code lokal über die Schnittstelle MCP mit MITTE OS verbinden. Der Zugriff ist zunächst auf das Lesen beschränkt. '+beitrag(2),'77ac712d24ec07cd2b1d6f1712dfe693025890ad','shayansal'],
      ['Eine Übersicht im Repository erklärt, wer welche Rechte und Aufgaben bei MITTE hat. '+beitrag(7),'b93a632bdcb2b856112d03de69487d18932d558b','shayansal'],
      ['Du kannst Diskussionen und Antworten auf- oder abwerten. Im Profil zeigt Karma, wie andere deine Beiträge bewerten. '+beitrag(10),null,'peerrich'],
      ['Die Mac-App zeigt ungelesene Nachrichten im Dock, meldet neue Nachrichten und lädt Updates automatisch.','3b52dd03867028d8b21ba801282d51941759bdf5','christianreber'],
      ['Die Desktop-App lädt eine neue Oberfläche automatisch, sobald keine ungespeicherten Eingaben mehr offen sind.','498b495cb08001776dc07b44c4a6db25cddfc7b1','christianreber']
    ])}</ul>
  </section>`
  // Die ersten neun Änderungen von v0.2 wurden zusammen auf GitHub veröffentlicht.
  const ersteFassung02=['e99b409ec1841648fa650ca8c19eccc351c84578','christianreber']
  return kopf('Changelog')+'<div class="versionsliste">'+ausblick+
    version(aktuelleVersion,[
      ['Auf der Startseite erscheinen deine Aufgaben und ungelesene Hinweise.',...ersteFassung02],
      ['Die Diskussionsliste zeigt, wer zuletzt geantwortet hat. Ein Klick öffnet die erste ungelesene Antwort.',...ersteFassung02],
      ['Du kannst Diskussionen speichern und abonnieren.',...ersteFassung02],
      ['Eigene Kommentare lassen sich nachträglich bearbeiten.',...ersteFassung02],
      ['Unter „Nachrichten“ kannst du mehrere Personen für einen Gruppenchat auswählen.',...ersteFassung02],
      ['Fragen zur Zukunft unserer Gesellschaft helfen dir, dich bei MITTE vorzustellen.',...ersteFassung02],
      ['Unter „Mithelfen“ findest du Aufgaben mit Zeitaufwand und Ansprechperson.',...ersteFassung02],
      ['Tages- und Wochenrückblick sind voreingestellt. Ein Link in der E-Mail führt zu den Einstellungen.',...ersteFassung02],
      ['Ungelesene Nachrichten und neue Versionen sind rot markiert.',...ersteFassung02]
    ],vergleich)+
    version('0.1',[
      ['Andere Geräte lassen sich unter „Mein Konto“ abmelden.','5791b8617f434d62cda3cb1c879a878b25b8cf67','christianreber'],
      ['Bei jeder Nutzung verlängert sich die Anmeldung auf 31 Tage.','7d570f8ed611bec8f8ed037f64b7fc9091358c60','christianreber'],
      ['Die Diskussionsliste zeigt Likes für den ersten Beitrag.','86676ff0f897bc6088a426fa9e88c9db61ddb5fd','christianreber'],
      ['Auch den ersten Beitrag einer Diskussion kannst du liken.','2a9cc62b774e645e94daa8edfd67c31c0c1c1b74','shayansal'],
      ['Jedes Mitglied hat eine Profilseite mit freiwilligen Kontaktangaben.','c2095e1b794bc3258a93cd9c34d1c1a8e2c14bb3','shayansal'],
      ['Mit @ kannst du Mitglieder und Seiten verlinken.','8f7daa4aa7af017a47fecec3a54df14fca89f119','shayansal'],
      ['Benachrichtigungen per E-Mail enthalten eine Vorschau und einen Link zum Beitrag.','f583cd8843c9f9fbdc60b1627d064e1e8478663c','christianreber'],
      ['Alle Mitglieder können per Link oder E-Mail einladen.','71a346ee4c888ea24f92e82512f208c784cc4bb7','christianreber'],
      ['Artikel in der Dokumentation lassen sich kommentieren.','7b4b06b7da2c63a97f2f97331c7e9303822668b7','christianreber'],
      ['Du kannst Fehler und Wünsche mit Bildern oder Videos melden.','3b68d009f0ee9dc41b78a520051f7c830c677b28','christianreber'],
      ['Projekte, Aufgaben und Diskussionen sind an einem Ort.','b02724910dc451467ad4681886905004dc51e5dc','christianreber']
    ])+'</div>'
}
