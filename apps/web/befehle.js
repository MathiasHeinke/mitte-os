// „König“ und „Koenig“ sind bei der Suche gleich. Andere Akzente wie in „René“ entfallen.
const umschrift={ä:'ae',ö:'oe',ü:'ue',ß:'ss'}
const trenner=/[\s\-/·–—]+/g
function suchform(wert) {
  const klein=String(wert??'').toLowerCase()
  if (!/[^\0-\x7f]/.test(klein)) return klein
  return klein.normalize('NFC').replace(/[äöüß]/g,z=>umschrift[z]).normalize('NFD').replace(/\p{M}/gu,'')
}
// Im Text trennen Bindestriche und Schrägstriche Wörter wie Leerzeichen.
const suchfolge=wert=>suchform(wert).replace(trenner,' ').trim()
const istWortzeichen=zeichen=>/[\p{L}\p{N}]/u.test(zeichen||'')

// Wortformen („Finanzierung“ ↔ „finanzieren“) und Umlautwechsel („Passwort“ ↔ „Passwörter“)
// ergänzen direkte Treffer nachrangig. Verglichen werden ganze Wörter, keine Wortteile.
const entumlauten=wert=>wert.replace(/ae/g,'a').replace(/oe/g,'o').replace(/(?<![aeq])ue/g,'u')
const endungen=[['ungen',3,'ung'],['ung',3],['ern',4],['en',3],['er',3],['es',3],['em',3],['et',4],['e',3],['n',4],['s',4]]
// Diese Wörter gleichen dem Stamm eines anderen Wortes, etwa „seit“ und „Seite“ oder „mein“ und „Meinung“.
const ohneWortformen=new Set(('mein meine meinem meinen meiner meines dein deine deinem deinen deiner deines '+
  'sein seine seinem seinen seiner seines ein eine einem einen einer eines ander andere anderem anderen anderer anderes '+
  'sich seit schon los unter unten ueber wegen wurde wurden wuerde wuerden internet').split(' '))
function wortformen(wort) {
  const formen=[{stamm:wort,ende:''}]
  const partizip=/^(.+ier)t(?:e[nmrs]?)?$/.exec(wort), aufA=/^(.+m)as?$/.exec(wort)
  if (partizip) formen.push({stamm:partizip[1],ende:'iert'})
  if (aufA && aufA[1].length>2) formen.push({stamm:aufA[1],ende:'a'})
  for (const [ende,min,art=ende] of endungen) {
    if (wort.endsWith(ende) && wort.length-ende.length>=min) formen.push({stamm:wort.slice(0,-ende.length),ende:art})
  }
  return formen
}
// Am Ende einer Zusammensetzung („Teamsitzung“) zählt nur ein ausreichend langer Stamm.
const gleicherStamm=(a,b)=>a===b || entumlauten(a).length>5 && b.endsWith(a)
function gleicheForm(a,b) {
  // „Prüfung“ gehört zu „prüfen“, aber „Bildung“ nicht zu „Bild“ und „Zeitung“ nicht zu „Zeiten“.
  if ((a.ende==='ung')!==(b.ende==='ung')) {
    const verb=a.ende==='ung'?b.ende:a.ende
    return ['en','n','et','iert'].includes(verb) && a.stamm!=='zeit' && gleicherStamm(a.stamm,b.stamm)
  }
  if (gleicherStamm(a.stamm,b.stamm)) return true
  // Ein Umlaut kommt mit einer Endung hinzu. Bei gleicher Endung sind es zwei Wörter wie „zählen“ und „zahlen“.
  if (a.ende===b.ende) return false
  const [ohneA,ohneB]=[a,b].map(form=>entumlauten(form.stamm))
  const mehr=(a.stamm.length-ohneA.length)-(b.stamm.length-ohneB.length)
  return !!mehr && ['e','er','en','ern'].includes((mehr>0?a:b).ende) && gleicherStamm(ohneA,ohneB)
}
// Das Muster findet Stellen, an denen eine Form des Wortes stehen kann. Danach entscheidet das ganze Wort.
function suchteil(wort) {
  const fest=ohneWortformen.has(wort) || !/^[\p{L}\p{N}]+$/u.test(wort), formen=wortformen(wort), bekannt=new Map()
  const stamm=fest?wort:formen.reduce((kurz,form)=>form.stamm.length<kurz.length?form.stamm:kurz,wort)
  const muster=stamm.replace(/[^\p{L}\p{N}]/gu,'\\$&').replace(/ae|oe|ue|[aou]/g,vokal=>vokal[0]+'e?')
  function passt(anderes) {
    if (!bekannt.has(anderes)) bekannt.set(anderes,anderes===wort || !fest && !ohneWortformen.has(anderes) &&
      wortformen(anderes).some(b=>formen.some(a=>gleicheForm(a,b))))
    return bekannt.get(anderes)
  }
  return {muster,passt}
}
// Ein eingegebener Bindestrich hält zusammen: „E-Mail“ sucht nicht nach „e“ und „mail“.
const suchbegriffe=wert=>String(wert??'').split(/\s+/).map(suchfolge).filter(Boolean).map(folge=>{
  const teile=folge.split(' ')
  return {folge,gebunden:teile.length>1,kompakt:folge.replaceAll(' ',''),teile:teile.map(suchteil),verbunden:new Map()}
})
function direkteStelle(inhalt,{folge,gebunden},ab=0) {
  let stelle=inhalt.indexOf(folge,ab)
  while (gebunden && stelle>0 && istWortzeichen(inhalt[stelle-1])) stelle=inhalt.indexOf(folge,stelle+1)
  return stelle
}
// Prüft nur Wörter an passenden Stellen, damit lange Texte nicht vollständig zerlegt werden.
function gebeugteStelle(inhalt,{teile},ab=0) {
  const [erster,...weitere]=teile
  if (weitere.some(teil=>inhalt.search(teil.muster)<0)) return
  const muster=new RegExp(erster.muster,'g')
  muster.lastIndex=ab
  for (let fund;fund=muster.exec(inhalt);) {
    let von=fund.index, bis=muster.lastIndex
    while (von>ab && istWortzeichen(inhalt[von-1])) von--
    while (istWortzeichen(inhalt[bis])) bis++
    if (erster.passt(inhalt.slice(von,bis))) {
      let ende=bis
      const folgt=weitere.every(teil=>{
        const wort=/^ [\p{L}\p{N}]+/u.exec(inhalt.slice(ende,ende+80))?.[0]
        ende+=wort?.length||0
        return wort && teil.passt(wort.slice(1))
      })
      if (folgt) return [von,ende]
    }
    muster.lastIndex=bis
  }
}
// „Email“ und „E-Mail“ sind gleich, auch in „E-Mail-Adresse“.
function zusammengeschrieben(inhalt,roh,{kompakt,gebunden,verbunden}) {
  if (kompakt.length<4) return false
  const gesucht={folge:kompakt,gebunden:true}
  if (gebunden && direkteStelle(inhalt,gesucht)>=0) return true
  for (let i=roh.indexOf('-');i>=0;) {
    let von=i, bis=i+1
    while (von && /\S/.test(roh[von-1])) von--
    while (bis<roh.length && /\S/.test(roh[bis])) bis++
    const wort=roh.slice(von,bis)
    if (!verbunden.has(wort)) verbunden.set(wort,direkteStelle(suchfolge(wort.replaceAll('-','')),gesucht)>=0)
    if (verbunden.get(wort)) return true
    i=roh.indexOf('-',bis)
  }
  return false
}
const kommtVor=(inhalt,roh,begriff)=>direkteStelle(inhalt,begriff)>=0 || !!gebeugteStelle(inhalt,begriff) ||
  zusammengeschrieben(inhalt,roh||'',begriff)

// Ein Bildplatzhalter erklärt keinen Texttreffer.
const auszug=inhalt=>beitraege.kurz(inhalt,' ')

// Befehle und Ziele teilen sich die Tastaturauswahl. Der Fokus bleibt im Suchfeld.
function palettenEintraege(wert='') {
  // Alle Wörter müssen vorkommen. Ihre Reihenfolge und die Stelle im Eintrag sind egal.
  const suche=suchfolge(wert), begriffe=suchbegriffe(wert)
  const ganzeFolge={folge:suche,gebunden:begriffe[0]?.gebunden}
  const aktionen=[
    ['aufgabe/neu','Neue Aufgabe','aufgaben','Aufgabe erstellen'],
    ['frage/neu','Neue Frage','diskussion','Diskussion starten'],
    ['projekt/neu','Neues Projekt','projekte','Projekt erstellen'],
    ['teams/neu','Neues Team','team','Team erstellen'],
    ['wissen/neu','Neuer Artikel','buch','Dokumentation hinzufügen'],
    ['mitglieder/einladen','Mitglied einladen','team','Einladung Einladungslink E-Mail'],
    ...(bewerbungen.verfuegbar()?[['mitglieder/bewerbungen/neu','Bewerbung eintragen','team','Bewerbungen Aufnahme']]:[]),
    ['nachrichten/neu','Neue Nachricht','post','Nachricht schreiben']
  ].map(([ziel,titel,symbol,stichworte])=>({ziel,titel,symbol,stichworte,art:'Befehl',gruppe:'Erstellen'}))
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
    const direkt=begriffe.every(b=>direkteStelle(alles,b)>=0)
    if (!direkt && !begriffe.every(b=>kommtVor(alles,texte.join('\n'),b))) return
    const titel=suchfolge(eintrag.titel), imTitel=direkteStelle(titel,ganzeFolge)
    // Feldgrenzen bleiben erhalten. Formatierung und zusätzliche Leerzeichen trennen keine Wortfolge.
    const zusammen=()=>begriffe.length===1 || felder.some((roh,i)=>{
      if (!begriffe.every(b=>direkteStelle(roh,b)>=0)) return false
      const lesbar=/[*_~`[\\&<]/.test(roh) ? suchfolge(auszug(texte[i])) : roh
      return direkteStelle(lesbar,ganzeFolge)>=0
    })
    const rang=!direkt?(begriffe.every(b=>kommtVor(titel,eintrag.titel,b))?6:7)
      :titel===suche || suchfolge(eintrag.art)===suche && eintrag.ziel.startsWith('aufgabe/')?0
      :imTitel===0?1:imTitel>0?2:begriffe.every(b=>direkteStelle(titel,b)>=0)?3:zusammen()?4:5
    liste.push({...eintrag,rang,begriffe})
  }
  const inhalt=(ziel,titel,symbol,art,texte=[titel])=>hinzufuegen({ziel,titel,symbol,art,texte},texte)
  for (const {stichworte,...aktion} of aktionen) hinzufuegen(aktion,[aktion.titel,stichworte])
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
function fundstelle({titel,art,texte,begriffe}) {
  if (!texte) return ''
  const sichtbar=titel+' '+art, gesucht=begriffe.filter(b=>!kommtVor(suchfolge(sichtbar),sichtbar,b))
  if (!gesucht.length) return ''
  const ganzeFolge={folge:begriffe.map(b=>b.folge).join(' '),gebunden:begriffe[0].gebunden}
  let quelle='', max=0
  for (const eintrag of texte) {
    if (!eintrag) continue
    const roh=suchfolge(eintrag)
    if (!gesucht.some(b=>kommtVor(roh,eintrag,b))) continue
    const kurz=auszug(eintrag), inhalt=suchfolge(kurz)
    // Die ganze Wortfolge geht einem einzelnen frühen Treffer vor, auch in einem späteren Kommentar.
    if (direkteStelle(inhalt,ganzeFolge)>=0) {
      quelle=kurz
      break
    }
    const punkte=gesucht.reduce((summe,b)=>summe+(direkteStelle(inhalt,b)>=0?101:kommtVor(inhalt,kurz,b)?100:0),0)
    if (punkte>max) {
      quelle=kurz
      max=punkte
    }
  }
  if (!quelle) return ''
  // Ein alleinstehendes Kombinationszeichen kann beim Normalisieren ganz entfallen.
  const teile=quelle.split(/\s+/).map(wort=>({wort,form:suchfolge(wort)})).filter(t=>t.form)
  const inhalt=teile.map(t=>t.form).join(' ')
  let laenge=0
  for (const teil of teile) {
    teil.von=laenge
    laenge+=teil.form.length+1
  }
  function teilBei(stelle) {
    let von=0, bis=teile.length-1
    while (von<bis) {
      const mitte=Math.ceil((von+bis)/2)
      if (teile[mitte].von<=stelle) von=mitte
      else bis=mitte-1
    }
    return von
  }
  // Liefert die Nummern der Wörter, in denen ein Begriff steht.
  function treffer(begriff,direkt) {
    const nummern=[]
    // Ein einzelner Buchstabe neben anderen Begriffen soll nicht fast jedes Wort hervorheben.
    const ganzesWort=begriff.folge.length===1 && begriffe.length>1
    for (let ab=0;ab<inhalt.length;) {
      let bereich
      if (direkt) {
        const von=direkteStelle(inhalt,begriff,ab)
        if (von>=0) bereich=[von,von+begriff.folge.length]
      } else bereich=gebeugteStelle(inhalt,begriff,ab)
      if (!bereich) break
      const [von,bis]=bereich
      if (!direkt || !ganzesWort || !istWortzeichen(inhalt[von-1]) && !istWortzeichen(inhalt[bis])) {
        for (let i=teilBei(von);i<=teilBei(bis-1);i++) nummern.push(i)
      }
      ab=bis
    }
    if (!direkt) teile.forEach((t,i)=>{ if (zusammengeschrieben(t.form,t.wort,begriff)) nummern.push(i) })
    return nummern
  }
  const erste=direkt=>gesucht.flatMap(b=>treffer(b,direkt)).reduce((a,b)=>Math.min(a,b),Infinity)
  const folge=direkteStelle(inhalt,ganzeFolge)
  let position=folge>=0?teilBei(folge):erste(true)
  if (position===Infinity) position=erste(false)
  if (position===Infinity) return ''
  const markiert=new Set(begriffe.flatMap(b=>[...treffer(b,true),...treffer(b,false)]))
  let anfang=position, vorlauf=0
  while (anfang>0 && (vorlauf+=teile[anfang-1].wort.length+1)<=24) anfang--
  const davor=teile.slice(anfang,position).map(t=>text(t.wort)).join(' ')
  return (anfang?'… ':'')+(davor?`<span class="vorlauf">${davor} </span>`:'')+
    teile.slice(position,position+24).map(({wort},i)=>markiert.has(position+i)?`<mark>${text(wort)}</mark>`:text(wort)).join(' ')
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
    const treffer=palettenEintraege(feld.value)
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
