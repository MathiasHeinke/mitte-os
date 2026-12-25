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

function beitragsbild(kennung) {
  const zuordnung=mitwirkende[kennung]
  if (!zuordnung) return '<span class="vorschauzeichen"><img src="/os/medien/zeichen.webp" alt="MITTE OS · Vorschau"></span>'
  const github='https://github.com/'+kennung
  // Eine geprüfte Zuordnung bleibt auch nach einer Umbenennung erhalten.
  const fest=daten?.konten?.find(k=>k.status==='aktiv' && k.beitragskonto===kennung.toLowerCase())
  const person=fest || (zuordnung.profilname && mitgliedskonto(zuordnung.profilname)) || mitgliedskonto(zuordnung.name)
  const profil=person?.kontakt?.github?.toLowerCase().replace(/\/$/,'')
  const passt=person && (person===fest || (!person.beitragskonto && (!profil || profil===github)))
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
    return eintraege.map(([satz,commit,kennung,{pr,zusatz}={}])=>{
      let inhalt=text(satz)
      if (zusatz==='mcp') inhalt+=' <button type="button" data-aktion="mcp-kopieren" title="MCP-Adresse kopieren"><span>https://mitte.de/mcp</span> kopieren</button> · <a href="/os/verbindungen" target="_self">Zugriff verwalten</a>'
      if (zusatz==='anleitung') inhalt+=' <a href="'+basis+anleitungMcp+'" target="_blank" rel="noopener noreferrer">Anleitung</a>'
      if (zusatz==='morgen') inhalt=inhalt.replace('Morgenüberblick','<a href="/os/konto/benachrichtigungen">Morgenüberblick</a>')
      if (pr) inhalt+=' '+link('pull/'+pr,'PR #'+pr,'Pull Request #'+pr+' auf GitHub')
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
  const gruppen=versionsbeitraege()
  const abschnitte=versionsfolge.map(({nummer,vorschau})=>{
    const liste=gruppen.filter(e=>e.version===nummer).flatMap(e=>e.eintraege)
    if (vorschau) return '<section class="ausblick"><h2>v'+nummer+' <span>In Entwicklung</span></h2><ul role="list">'+punkte(liste)+'</ul></section>'
    return version(nummer,liste,nummer===aktuelleVersion?vergleich:'')
  })
  return kopf('Changelog')+'<div class="versionsliste">'+abschnitte.join('')+'</div>'
}
