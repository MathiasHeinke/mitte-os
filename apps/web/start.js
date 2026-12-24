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

async function mcpAdresseKopieren(adresse) {
  try {
    await navigator.clipboard.writeText(adresse.textContent)
    hinweis('MCP-Adresse kopiert.')
  } catch {
    window.getSelection()?.selectAllChildren(adresse)
    hinweis('Bitte kopiere die markierte MCP-Adresse.')
  }
}

function neuigkeiten() {
  const basis='https://github.com/christianreber/mitte-os/'
  const vorher='d18e3aeb54b4926d1ae8f5a869383a6bf3e55b7b'
  const stand=document.documentElement?.dataset.stand
  const link=(pfad,label,titel)=>`<a class="quellverweis" href="${basis}${pfad}" target="_blank" rel="noopener noreferrer" aria-label="${titel}">${label}${icon('pfeil',12)}</a>`
  const vergleich=/^[a-f0-9]{40}$/.test(stand) && stand!==vorher
    ?link('compare/'+vorher+'...'+stand,'Commits auf GitHub','Alle Änderungen seit v0.1 auf GitHub'):''
  function punkte(eintraege) {
    return eintraege.map(([inhalt,commit,kennung])=>{
      const commits=Array.isArray(commit)?commit:[commit]
      const verweise=commits.filter(Boolean).map(id=>{
        const kurz=id.slice(0,7)
        return link('commit/'+id,kurz,'Commit '+kurz+' auf GitHub')
      })
      return `<li>${beitragsbild(kennung)}<span>${[inhalt,...verweise].join(' ')}</span></li>`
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
  const liste=nummer=>versionsbeitraege(beitrag).filter(e=>e.version===nummer).flatMap(e=>e.eintraege)
  const ausblick=`<section class="ausblick">
    <h2>v0.3 <span>In Entwicklung</span></h2>
    <ul role="list">${punkte(liste('0.3'))}</ul>
  </section>`
  return kopf('Changelog')+'<div class="versionsliste">'+ausblick+
    version(aktuelleVersion,liste(aktuelleVersion),vergleich)+
    version('0.1',[
      ['Andere Geräte unter „Mein Konto“ abmelden.','5791b8617f434d62cda3cb1c879a878b25b8cf67','christianreber'],
      ['Nach jeder Nutzung bleibst du 31 Tage angemeldet.','7d570f8ed611bec8f8ed037f64b7fc9091358c60','christianreber'],
      ['Likes sind in der Diskussionsliste sichtbar.','86676ff0f897bc6088a426fa9e88c9db61ddb5fd','christianreber'],
      ['Auch den ersten Beitrag einer Diskussion liken.','2a9cc62b774e645e94daa8edfd67c31c0c1c1b74','shayansal'],
      ['Mitgliederprofile mit freiwilligen Kontaktangaben.','c2095e1b794bc3258a93cd9c34d1c1a8e2c14bb3','shayansal'],
      ['Mit @ Mitglieder und Seiten verlinken.','8f7daa4aa7af017a47fecec3a54df14fca89f119','shayansal'],
      ['E-Mail-Benachrichtigungen mit Vorschau und Link zum Beitrag.','f583cd8843c9f9fbdc60b1627d064e1e8478663c','christianreber'],
      ['Alle Mitglieder können per Link oder E-Mail einladen.','71a346ee4c888ea24f92e82512f208c784cc4bb7','christianreber'],
      ['Artikel in der Dokumentation kommentieren.','7b4b06b7da2c63a97f2f97331c7e9303822668b7','christianreber'],
      ['Fehler und Wünsche mit Bildern oder Videos melden.','3b68d009f0ee9dc41b78a520051f7c830c677b28','christianreber'],
      ['Projekte, Aufgaben und Diskussionen sind an einem Ort.','b02724910dc451467ad4681886905004dc51e5dc','christianreber']
    ])+'</div>'
}
