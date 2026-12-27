// „König“ und „Koenig“ sind bei der Suche gleich. Andere Akzente wie in „René“ entfallen.
const umschrift={ä:'ae',ö:'oe',ü:'ue',ß:'ss'}
const trenner=/[\s\-/·–—]+/g
function suchform(wert) {
  const klein=String(wert??'').toLowerCase()
  if (!/[^\0-\x7f]/.test(klein)) return klein
  return klein.normalize('NFC').replace(/[äöüß]/g,z=>umschrift[z]).normalize('NFD').replace(/\p{M}/gu,'')
}
// Bindestriche und Schrägstriche trennen Wörter wie Leerzeichen („KI-Modelle“ und „KI Modelle“).
const suchfolge=wert=>suchform(wert).replace(trenner,' ').trim()
// Umlautwechsel und gebeugte Endungen („Passwörter“ ↔ „Passwort“, „Finanzierung“ ↔ „finanzieren“)
// greifen nur als nachrangige Ergänzung zu direkten Treffern.
const entumlauten=wert=>wert.replace(/ae/g,'a').replace(/oe/g,'o').replace(/(?<![aeq])ue/g,'u')
const endungen=['ungen','ung','ern','en','er','es','em','et','e','n','s']
function wortstamm(wort) {
  const w=entumlauten(wort)
  if (w.length<5) return w
  const m=/[aeiouy][^aeiouy]/.exec(w)
  const grenze=Math.max(4,m?m.index+2:w.length)
  if (/iert(?:e|en)?$/.test(w)) {
    const rest=w.replace(/t(?:e|en)?$/,'')
    if (rest.length>=grenze) return rest
  }
  for (const ende of endungen) {
    const min=ende==='ern'?Math.max(5,grenze):grenze
    if (w.endsWith(ende) && w.length-ende.length>=min) return w.slice(0,-ende.length)
  }
  return w
}
// Ein Bildplatzhalter erklärt keinen Texttreffer.
const auszug=inhalt=>beitraege.kurz(inhalt,' ')

// Befehle und Ziele teilen sich die Tastaturauswahl. Der Fokus bleibt im Suchfeld.
function palettenEintraege(wert='') {
  // Alle Wörter müssen vorkommen. Ihre Reihenfolge und die Stelle im Eintrag sind egal.
  const suche=suchfolge(wert), worte=suche.split(' '), staemme=worte.map(wortstamm)
  const aktionen=[
    ['aufgabe/neu','Neue Aufgabe','aufgaben','Aufgabe erstellen'],
    ['frage/neu','Neue Frage','diskussion','Diskussion starten'],
    ['projekt/neu','Neues Projekt','projekte','Projekt erstellen'],
    ['teams/neu','Neues Team','team','Team erstellen'],
    ['wissen/neu','Neuer Artikel','buch','Dokumentation hinzufügen'],
    ['mitglieder/einladen','Mitglied einladen','team','Einladung Einladungslink E-Mail'],
    ...(bewerbungen.verfuegbar()?[['mitglieder/bewerbungen/neu','Bewerbung eintragen','team','Bewerbungen Aufnahme']]:[]),
    ['nachrichten/neu','Neue Nachricht','post','Nachricht schreiben']
  ].map(([ziel,titel,symbol,begriffe])=>({ziel,titel,symbol,begriffe,art:'Befehl',gruppe:'Erstellen'}))
  const seiten=[...hauptbereiche(profil()),'entscheidungen','projekte','teams','nachrichten','neuigkeiten']
    .map(ziel=>({ziel,titel:bereiche[ziel][0],symbol:bereiche[ziel][1],art:'Bereich',gruppe:'Bereiche'}))
  const nachAufgaben=seiten.findIndex(e=>e.ziel==='aufgaben')+1
  seiten.splice(nachAufgaben,0,{ziel:'aufgaben/roadmap',titel:'Roadmap',symbol:'verlauf',art:'Bereich',gruppe:'Bereiche'})
  seiten.splice(nachAufgaben,0,{ziel:'aufgaben/meine',titel:'Meine Aufgaben',symbol:'person',art:'Bereich',gruppe:'Bereiche'})
  if (!suche) return [...aktionen,...seiten]

  const liste=[]
  // Zusammenhängende Treffer gehen verstreuten Wörtern vor, Titel gehen dem übrigen Text vor.
  function hinzufuegen(eintrag,texte) {
    const felder=texte.map(suchfolge), alles=felder.join('\n')
    const direkt=worte.every(w=>alles.includes(w))
    if (!direkt && !staemme.every(s=>entumlauten(alles).includes(s))) return
    const titel=suchfolge(eintrag.titel)
    // Feldgrenzen bleiben erhalten. Formatierung und zusätzliche Leerzeichen trennen keine Wortfolge.
    const zusammen=()=>worte.length===1 || felder.some((roh,i)=>{
      if (!worte.every(w=>roh.includes(w))) return false
      const lesbar=/[*_~`[\\&<]/.test(roh) ? suchfolge(auszug(texte[i])) : roh
      return lesbar.includes(suche)
    })
    const rang=!direkt?(staemme.every(s=>entumlauten(titel).includes(s))?6:7)
      :titel===suche || suchfolge(eintrag.art)===suche && eintrag.ziel.startsWith('aufgabe/')?0
      :titel.startsWith(suche)?1:titel.includes(suche)?2:worte.every(w=>titel.includes(w))?3:zusammen()?4:5
    liste.push({...eintrag,rang,worte,staemme})
  }
  const inhalt=(ziel,titel,symbol,art,texte=[titel])=>hinzufuegen({ziel,titel,symbol,art,texte},texte)
  for (const {begriffe,...aktion} of aktionen) hinzufuegen(aktion,[aktion.titel,begriffe])
  for (const bereich of seiten) hinzufuegen(bereich,[bereich.titel])
  for (const p of projekte) inhalt('projekt/'+p.id,p.titel,projektmotiv(p),'Projekt',[p.titel,p.ziel,p.person])
  for (const a of aufgaben) {
    inhalt('aufgabe/'+a.id,a.titel,'aufgaben',kuerzel(a)+(a.status==='abgelehnt'?' · Abgelehnt':''),
      [kuerzel(a),a.titel,a.person,a.inhalt,...a.kommentare.map(k=>k.inhalt)])
  }
  for (const f of fragen) {
    const texte=[f.titel,f.grund,f.person,...f.beitraege.map(a=>a.inhalt),...f.verlauf.flatMap(b=>[b.ergebnis,b.grund])]
    const entscheidung=beschluss(f)
    if (entscheidung) inhalt('entscheidung/'+f.id,entscheidung.ergebnis,'entscheidung','Entscheidung',texte)
    else inhalt('frage/'+f.id,f.titel,'diskussion',istAbgeschlossen(f)?'Abgeschlossen':'Offene Frage',texte)
  }
  for (const [ziel,titel,texte] of dokumentation.suchbar()) inhalt(ziel,titel,'buch','Dokumentation',texte)
  for (const t of daten.teams) inhalt('teams/'+t.id,t.name,'teams','Team')
  for (const n of teamnamen()) if (n!==profil().name) inhalt(gemeinsam.direkt(n),n,'post','Direktnachricht')
  beispiele.forEach((gruppe,g)=>gruppe.forEach(([titel,,entwurf],t)=>
    inhalt('entwurf/'+g+'/'+t,titel,'vorschau','Entwurf · '+kapitel[g],[titel,entwurf])))
  return liste.sort((a,b)=>a.rang-b.rang)
}

// Zeigt die Textstelle, wenn Titel und Art allein den Treffer nicht erklären.
function fundstelle({titel,art,texte,worte,staemme=worte.map(wortstamm)}) {
  if (!texte) return ''
  const sichtbar=suchfolge(titel+' '+art), sichtbarGrund=entumlauten(sichtbar)
  const gesucht=worte.map((wort,i)=>({wort,stamm:staemme[i]}))
    .filter(g=>!sichtbar.includes(g.wort) && !sichtbarGrund.includes(g.stamm))
  if (!gesucht.length) return ''
  const folge=worte.join(' ')
  let quelle='', max=0, istFolge=false
  for (const eintrag of texte) {
    if (!eintrag) continue
    const roh=suchfolge(eintrag), rohGrund=entumlauten(roh)
    if (!gesucht.some(g=>roh.includes(g.wort) || rohGrund.includes(g.stamm))) continue
    const kurz=auszug(eintrag), inhalt=suchfolge(kurz), inhaltGrund=entumlauten(inhalt)
    // Die ganze Wortfolge geht einem einzelnen frühen Treffer vor, auch in einem späteren Kommentar.
    if (inhalt.includes(folge)) {
      quelle=kurz
      istFolge=true
      break
    }
    const alle=gesucht.filter(g=>inhalt.includes(g.wort) || inhaltGrund.includes(g.stamm)).length
    const direkt=gesucht.filter(g=>inhalt.includes(g.wort)).length
    const punkte=alle*100+direkt
    if (punkte>max) {
      quelle=kurz
      max=punkte
    }
  }
  if (!quelle) return ''
  // Ein alleinstehendes Kombinationszeichen kann beim Normalisieren ganz entfallen.
  const teile=quelle.split(/\s+/).map(wort=>{
    const form=suchfolge(wort)
    return {wort,form,grund:entumlauten(form)}
  }).filter(t=>t.form)
  let position=istFolge?teile.findIndex((t,i)=>t.form.includes(worte[0]) &&
    teile.slice(i,i+worte.length).map(x=>x.form).join(' ').includes(folge)):-1
  if (position<0) position=teile.findIndex(t=>gesucht.some(g=>t.form.includes(g.wort)))
  if (position<0) position=teile.findIndex(t=>gesucht.some(g=>t.grund.includes(g.stamm)))
  if (position<0) return ''
  let anfang=position, vorlauf=0
  while (anfang>0 && (vorlauf+=teile[anfang-1].wort.length+1)<=24) anfang--
  const markieren=({wort,form,grund})=>worte.some((w,i)=>form.includes(w) || grund.includes(staemme[i]))?`<mark>${text(wort)}</mark>`:text(wort)
  const davor=teile.slice(anfang,position).map(t=>text(t.wort)).join(' ')
  return (anfang?'… ':'')+(davor?`<span class="vorlauf">${davor} </span>`:'')+
    teile.slice(position,position+24).map(markieren).join(' ')
}

const befehlspalette=(()=>{
  let dialog,feld,liste,eintraege,auswahl,beobachter
  // Erst beim Annähern an den sichtbaren Bereich auswerten, auch am Ende langer Listen.
  function ergaenzen(zeile) {
    if (!zeile.isConnected || !zeile.hasAttribute('data-auszug')) return
    beobachter.unobserve(zeile)
    zeile.removeAttribute('data-auszug')
    const stelle=fundstelle(eintraege[zeile.dataset.index])
    if (stelle) zeile.querySelector('.treffertext').insertAdjacentHTML('beforeend',`<small class="kurz">${stelle}</small>`)
  }
  function markieren(index) {
    if (!eintraege.length) return
    const zuvor=liste.querySelector('[aria-selected="true"]')
    const nummer=(index+eintraege.length)%eintraege.length
    const eintrag=$('#treffer-'+nummer)
    if (zuvor===eintrag) return
    zuvor?.setAttribute('aria-selected','false')
    auswahl=nummer
    eintrag.setAttribute('aria-selected','true')
    feld.setAttribute('aria-activedescendant',eintrag.id)
    ergaenzen(eintrag)
    eintrag.scrollIntoView({block:'nearest'})
  }
  function suchen() {
    const suche=suchfolge(feld.value)
    beobachter.disconnect()
    const treffer=palettenEintraege(suche)
    auswahl=0
    feld.removeAttribute('aria-activedescendant')
    let gruppe=''
    liste.innerHTML=treffer.map((eintrag,i)=>{
      const {titel,symbol,art,gruppe:rubrik}=eintrag
      const kopf=!suche && gruppe!==rubrik?`<div role="presentation" class="befehlsgruppe">${rubrik}</div>`:''
      gruppe=rubrik
      const imText=eintrag.rang===4 || eintrag.rang===5 || eintrag.rang===7
      return `${kopf}<div id="treffer-${i}" role="option" data-index="${i}"${imText?' data-auszug':''} aria-selected="false">
        ${icon(symbol,17,art==='Projekt')}<span class="treffertext"><strong class="kurz">${text(titel)}</strong></span>
        ${suche?`<small>${text(art)}</small>`:''}</div>`
    }).join('')
    eintraege=treffer
    liste.scrollTop=0
    for (const zeile of liste.querySelectorAll('[data-auszug]')) beobachter.observe(zeile)
    const leer=!eintraege.length
    $('#keine-treffer').hidden=!leer
    $('#tastenhilfe').hidden=leer
    markieren(0)
  }
  function ausfuehren(index) {
    const ziel=eintraege[index]?.ziel
    if (!ziel) return
    dialog.close()
    const imProjekt=seite==='projekt' && projekt
    if (ziel==='aufgabe/neu' && (imProjekt || seite==='aufgaben')) {
      return navigieren(ausListe('aufgabe/neu'+neueAufgabeProjekt()))
    }
    if (ziel==='frage/neu' && (imProjekt || seite==='fragen')) return neueFrage()
    navigieren(ziel)
  }
  function vorbereiten() {
    dialog=$('#befehle')
    dialog.innerHTML=`<div class="palette">
      <div class="suchleiste">${icon('suche',20)}
        <input id="suche" type="text" role="combobox" aria-label="Suche" aria-autocomplete="list"
          aria-controls="treffer" aria-expanded="true" autocomplete="off" spellcheck="false"
          placeholder="Suchen oder Befehl eingeben …" autofocus>
        <button type="button" aria-label="Schließen" title="Schließen (Escape)"><kbd>Esc</kbd></button>
      </div>
      <div id="treffer" role="listbox" aria-label="Befehle und Suchergebnisse"></div>
      <p id="keine-treffer" role="status" hidden>Keine Treffer</p>
      <div id="tastenhilfe" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> Auswählen <kbd>↵</kbd> Öffnen</div>
    </div>`
    feld=$('#suche')
    liste=$('#treffer')
    beobachter=new IntersectionObserver(eintraege=>{
      for (const e of eintraege) if (e.isIntersecting) ergaenzen(e.target)
    },{root:liste,rootMargin:'200px 0px'})
    dialog.addEventListener('close',()=>{
      if (dialog.open) return
      beobachter.disconnect()
      liste.replaceChildren()
      eintraege=[]
    })
    feld.addEventListener('input',suchen)
    feld.addEventListener('keydown',e=>{
      if (e.isComposing || !['ArrowUp','ArrowDown','Enter'].includes(e.key)) return
      e.preventDefault()
      if (e.key==='Enter') ausfuehren(auswahl)
      else markieren(auswahl+(e.key==='ArrowDown'?1:-1))
    })
    liste.addEventListener('pointermove',e=>{
      const zeile=e.target.closest('[role=option]')
      if (zeile && e.pointerType==='mouse' && (e.movementX || e.movementY)) markieren(Number(zeile.dataset.index))
    })
    liste.addEventListener('mousedown',e=>e.preventDefault())
    dialog.addEventListener('click',e=>{
      e.stopPropagation()
      if (e.target===dialog || e.target.closest('button')) return dialog.close()
      const zeile=e.target.closest('[role=option]')
      if (zeile) ausfuehren(Number(zeile.dataset.index))
    })
  }
  function umschalten() {
    if (!dialog) vorbereiten()
    if (dialog.open) return dialog.close()
    profilSchliessen()
    document.body.classList.remove('offen')
    feld.value=''
    dialog.showModal()
    suchen()
  }
  return {
    umschalten,
    offen:()=>!!dialog?.open,
    schliessen:()=>dialog?.close()
  }
})()
