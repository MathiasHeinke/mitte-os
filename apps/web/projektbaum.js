// Ein Baum pro Projekt in der vorhandenen Navigation. Aufklappen ist
// unabhängig vom Seitenwechsel; der Verlauf rechts bleibt dabei unberührt.
const projektbaum=(()=>{
  let zug,letzteSeite,automatisch
  const manuell=new Set(),gefaltet=new Set()
  try {
    for (const key of JSON.parse(sessionStorage.getItem('mitte-zweige-zu')||'[]')) gefaltet.add(key)
    for (const key of JSON.parse(sessionStorage.getItem('mitte-projektbaum')||'[]')) manuell.add(key)
  } catch {}
  const projektVon=el=>findeProjekt(el.closest('[data-projektbaum]')?.dataset.projektbaum)
  const bereich=p=>document.getElementById('baum-'+p.id)
  function oeffnen(p,offen) {
    const key=rubrikSchluessel(p.id)
    if (offen) manuell.add(key)
    else {
      manuell.delete(key)
      if (automatisch===key) automatisch=null
    }
    try {sessionStorage.setItem('mitte-projektbaum',JSON.stringify([...manuell]))} catch {}
  }
  function aufklappen(f) {
    const p=findeProjekt(f.projekt)
    if (!p) return
    const {a}=kanalplan.ort(kanalplan.lesen(p,fragen),f.id)
    for (const key of [['projekt',f.projekt,a?.id],['frage',f.id]]) {
      gefaltet.delete(rubrikSchluessel('baum:'+JSON.stringify(key)))
    }
    try {sessionStorage.setItem('mitte-zweige-zu',JSON.stringify([...gefaltet]))} catch {}
  }
  function falter(schluessel,name,inhalt,link='',aktionen='') {
    const key='baum:'+JSON.stringify(schluessel)
    const offen=!gefaltet.has(rubrikSchluessel(key))
    const ziel='zweig-'+encodeURIComponent(key)
    const titel=text(name)
    const art=link?'thread':'abschnitt'
    const wert=schluessel.at(-1)
    return `<div class="ast" data-${art}="${wert}">
      <div class="astkopf" data-ablage="${art}" data-id="${wert}">
        <button data-aktion="rubrik" class="aufklappen" data-wert="${text(key)}" aria-label="${titel}"
          aria-controls="${ziel}" aria-expanded="${offen}">${icon('rechts',14)}${link?'':`<span class="kurz">${titel}</span>`}</button>
        ${link}${aktionen}
      </div>
      <div class="zweige" id="${ziel}" ${offen?'':'hidden'}>${inhalt}</div>
    </div>`
  }
  function zeile(ziel,titel,aktiv,motiv,art='',wert='') {
    const griff=art?`draggable="true" data-art="${art}" data-id="${wert}" aria-description="Verschieben mit Ziehen, Rechtsklick oder Umschalt+F10"`:''
    return `<a href="${ziel}" title="${text(titel)}" ${aktiv?'aria-current="page"':''} ${griff}>
      ${motiv}<span class="kurz">${text(titel)}</span></a>`
  }
  function eintraege(p) {
    const liste=fragen.filter(f=>f.projekt===p.id && !f.vorstellung && !istAbgeschlossen(f))
    const plan=kanalplan.lesen(p,fragen)
    const offen=new Map(liste.map(f=>[f.id,f]))
    const auftraege=Map.groupBy(aufgaben.filter(a=>a.projekt===p.id && a.unterchat && a.status!=='abgelehnt'),a=>kanalplan.key(a.frage,a.unterchat))
    function chatzeile(k) {
      const [quelle,wert]=k.split(':')
      const f=offen.get(quelle),chat=unterchat.finden(f,Number(wert)||wert)
      if (!chat) return ''
      const aktiv=seite==='frage' && id===f.id && unterchat.nummer(f)===chat.id
      const stift=unterchat.darfBenennen(f,chat,profil().name)?taste('chat-name','stift','Umbenennen: '+text(chat.name),k):''
      return `<div class="chateintrag" data-ablage="chat" data-id="${k}">${zeile(unterchat.pfad(f,chat.id),chat.name,aktiv,icon('chat',14),'chat',k)}${stift}</div>`+
        (auftraege.get(k)||[]).map(a=>zeile('/os/aufgabe/'+a.id+'?aus=frage/'+f.id,kuerzel(a)+' · '+a.titel,
          seite==='aufgabe' && id===a.id,aufgabenSymbol(a.status))).join('')
    }
    function thread(t) {
      const f=offen.get(t.id)
      if (!f) return ''
      const aktiv=seite==='frage' && id===f.id && !unterchat.nummer(f)
      const link=zeile('/os/frage/'+f.id+'?aus=projekt/'+p.id+'/fragen',f.titel,aktiv,'','thread',f.id)
      const plus=taste('chat-neu','plus','Unterchat anlegen: '+text(f.titel),f.id)
      const zweige=t.chats.map(chatzeile).join('')
      return zweige?falter(['frage',f.id],f.titel,zweige,link,plus):
        `<div class="astkopf blatt" data-ablage="thread" data-thread="${f.id}" data-id="${f.id}">${link}${plus}</div>`
    }
    const neu='/os/frage/neu/'+p.id+'?aus=projekt/'+p.id+'/fragen'
    return plan.map(a=>{
      const kinder=a.threads.map(thread).join('')
      const name=text(a.name)
      const plus=`<a class="symbol" href="${neu}&amp;abschnitt=${a.id}" aria-label="Thread in ${name} anlegen" title="Thread in ${name} anlegen">${icon('plus',15)}</a>`
      const leer=`<a class="erster-thread" data-ablage="abschnitt" data-id="${a.id}" href="${neu}&amp;abschnitt=${a.id}">Thread anlegen</a>`
      return falter(['projekt',p.id,a.id],a.name,kinder||leer,'',taste('abschnitt-name','stift','Abschnitt umbenennen: '+name,a.id)+plus)
    }).join('')+
      `<div class="baumaktionen">
        ${knopf('abschnitt-neu',icon('plus',14)+' Abschnitt anlegen','','abschnitt-neu')}
        <a class="symbol" href="${neu}" aria-label="Neuer Thread" title="Neuer Thread">${icon('diskussion',15)}</a>
      </div>`+
      (fragen.some(f=>f.projekt===p.id && istAbgeschlossen(f))?
        `<a class="archiv" href="/os/abgeschlossen/${p.id}">${icon('verlauf',15)} Abgeschlossen</a>`:'')
  }
  function benennen(p,id) {
    const plan=kanalplan.lesen(p,fragen)
    const alt=plan.find(a=>a.id===id)
    const d=unterchat.fenster(alt?'Abschnitt umbenennen':'Abschnitt anlegen',
      `<label>Name<input name="titel" required autofocus maxlength="60" autocomplete="off" placeholder="z. B. Entwicklung" value="${text(alt?.name||'')}"></label>`,
      alt?'Speichern':'Anlegen')
    const feld=d.querySelector('input')
    feld.select()
    d.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const name=feld.value.trim().normalize('NFC')
      if (!name || plan.some(a=>a!==alt && a.name.toLowerCase()===name.toLowerCase())) {
        d.querySelector('[role=alert]').textContent=name?'Der Name ist im Projekt schon vergeben.':'Gib einen Namen ein.'
        return feld.focus()
      }
      if (alt) alt.name=name
      else plan.push({id:neuId(),name,threads:[]})
      p.kanalplan=plan
      d.close()
      sichern()
      zeichnen(true)
      if (!alt) bereich(p)?.querySelector('[data-abschnitt="'+plan.at(-1).id+'"] a')?.focus()
    }
  }
  function bewegen({art,id,projekt},nach,vor) {
    const p=findeProjekt(projekt)
    if (!p) return
    const plan=kanalplan.lesen(p,fragen)
    if (!kanalplan.verschieben(plan,art,id,nach,vor)) return
    const probe={...p,kanalplan:plan}
    if (!kanalplan.gueltig({projekte:[p]},{projekte:[probe],fragen})) return hinweis('Im Ziel gibt es bereits einen Unterchat mit diesem Namen.')
    p.kanalplan=plan
    const f=findeFrage(art==='thread'?id:nach)
    aufklappen(f)
    sichern()
    zeichnen(true)
    bereich(p)?.querySelector('[data-art="'+art+'"][data-id="'+id+'"]')?.focus({preventScroll:true})
  }
  function position(e) {
    if (!zug) return
    const ziel=e.target.closest('[data-ablage]')
    if (!ziel || projektVon(ziel)?.id!==zug.projekt) return
    const {ablage,id}=ziel.dataset
    if (zug.art==='thread' && ablage==='abschnitt' || zug.art==='chat' && ablage==='thread') return {ziel,nach:id,art:'hinein'}
    if (zug.art!==ablage || zug.id===id) return
    const nach=ablage==='thread'?ziel.closest('[data-abschnitt]').dataset.abschnitt:ziel.closest('[data-thread]').dataset.thread
    const rahmen=ziel.getBoundingClientRect()
    const danach=e.clientY>rahmen.top+rahmen.height/2
    const reihe=Array.from(ziel.closest('.zweige').querySelectorAll('[data-ablage="'+ablage+'"]'))
    const vor=danach?reihe[reihe.indexOf(ziel)+1]?.dataset.id:id
    return {ziel,nach,vor,art:danach?'danach':'davor'}
  }
  const quelle=el=>({art:el.dataset.art,id:el.dataset.id,projekt:projektVon(el).id})
  function verschiebemenue(e) {
    const el=e.target.closest('[data-art]')
    if (!el) return
    e.preventDefault()
    const start=quelle(el),plan=kanalplan.lesen(projektVon(el),fragen)
    const ziele=start.art==='thread'?plan:plan.flatMap(a=>a.threads.map(t=>findeFrage(t.id)).filter(f=>!istAbgeschlossen(f)))
    const d=unterchat.fenster('Verschieben',`<p>${text(el.title)}</p><label>${start.art==='thread'?'Abschnitt':'Thread'}
      <select name="ziel">${ziele.map(z=>option(z.id,z.name||z.titel,'')).join('')}</select></label>`,'Verschieben')
    const form=d.querySelector('form')
    auswahlGestalten([form.elements.ziel])
    form.onsubmit=e=>{e.preventDefault();d.close();bewegen(start,form.elements.ziel.value)}
  }
  function verbinden(liste) {
    function abwaehlen() {
      liste.querySelectorAll('[data-marke]').forEach(el=>delete el.dataset.marke)
    }
    liste.ondragstart=e=>{
      const el=e.target.closest('[data-art]')
      if (!el) return e.preventDefault()
      zug=quelle(el)
      e.dataTransfer.effectAllowed='move'
      e.dataTransfer.setData('text/plain',el.title)
    }
    liste.ondragover=e=>{
      abwaehlen()
      const ort=position(e)
      if (!ort) return
      e.preventDefault()
      e.dataTransfer.dropEffect='move'
      ort.ziel.dataset.marke=ort.art
    }
    liste.ondragend=()=>{zug=null;abwaehlen()}
    liste.ondrop=e=>{
      e.preventDefault()
      const ort=position(e),start=zug
      liste.ondragend()
      if (ort) bewegen(start,ort.nach,ort.vor)
    }
    liste.oncontextmenu=verschiebemenue
    liste.onkeydown=e=>{if (e.key==='F10' && e.shiftKey) verschiebemenue(e)}
    liste.onclick=e=>{
      const el=e.target.closest('button,a')
      if (!el) return
      const p=projektVon(el)
      if (!p) return
      if (el.matches('.projektlink') && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) automatisch=rubrikSchluessel(p.id)
      if (el.matches('[data-aktion=rubrik]')) {
        e.stopPropagation()
        const inhalt=document.getElementById(el.getAttribute('aria-controls'))
        inhalt.hidden=!inhalt.hidden
        el.setAttribute('aria-expanded',String(!inhalt.hidden))
        const key=rubrikSchluessel(el.dataset.wert)
        if (inhalt.hidden) gefaltet.add(key)
        else gefaltet.delete(key)
        try { sessionStorage.setItem('mitte-zweige-zu',JSON.stringify([...gefaltet])) } catch {}
      } else if (el.matches('.projektpfeil')) {
        e.stopPropagation()
        const offen=bereich(p).hidden
        oeffnen(p,offen)
        aktualisieren(p,el.closest('[data-projektbaum]'),offen)
      } else if (['abschnitt-neu','abschnitt-name'].includes(el.dataset.aktion)) {
        e.stopPropagation()
        benennen(p,el.dataset.wert)
      }
    }
  }
  function aktualisieren(p,zeile,offen) {
    const inhalt=zeile.querySelector('.projektinhalt'),pfeil=zeile.querySelector('.projektpfeil')
    pfeil.setAttribute('aria-expanded',String(offen))
    inhalt.hidden=!offen
    if (!offen) {
      inhalt.replaceChildren()
      inhalt.vorlage=null
      return
    }
    const html=eintraege(p)
    if (inhalt.vorlage===html) return
    const fokus=inhalt.contains(document.activeElement)?document.activeElement:null
    inhalt.innerHTML=inhalt.vorlage=html
    if (fokus) Array.from(inhalt.querySelectorAll('button,a')).find(e=>
      fokus.href?e.href===fokus.href:e.dataset.aktion===fokus.dataset.aktion &&
      e.dataset.wert===fokus.dataset.wert)?.focus({preventScroll:true})
  }
  function anzeigen(liste,projekte) {
    const a=seite==='aufgabe'?aufgaben.find(a=>a.id===id):null
    const ursprung=seite==='aufgabe' && id==='neu' && reiter?.startsWith('aus-')?findeFrage(reiter.slice(4)):null
    const aktiv=seite==='frage' && id==='neu'?findeProjekt(reiter):
      seite==='projekt' || seite==='frage'?projekt:
      seite==='abgeschlossen'?findeProjekt(id):findeProjekt(a?.projekt||ursprung?.projekt)
    const pfad=rubrikSchluessel(location.pathname+location.search)
    if (letzteSeite!==pfad) automatisch=aktiv && rubrikSchluessel(aktiv.id)
    if (aktiv && letzteSeite!==pfad) {
      const nr=seite==='frage' && frage?unterchat.nummer(frage):a?.unterchat
      const quelle=a?.frage?findeFrage(a.frage):frage
      const ziel=quelle && unterchat.zuordnung(quelle,nr).thread
      if (ziel) aufklappen(ziel)
    }
    const wechsel=letzteSeite!==pfad
    letzteSeite=pfad
    if (!liste.onclick) verbinden(liste)
    const alt=new Map(Array.from(liste.children,el=>[el.dataset.projektbaum,el]))
    for (const [i,p] of projekte.entries()) {
      const zeile=alt.get(p.id)||document.createElement('div')
      alt.delete(p.id)
      zeile.dataset.projektbaum=p.id
      const name=text(p.titel)
      const kopf=`<div class="projektkopf">
        <button class="projektpfeil aufklappen" type="button" aria-label="Unterbereiche: ${name}" aria-controls="baum-${p.id}">${icon('rechts',14)}</button>
        <a class="projektlink" href="/os/projekt/${p.id}" title="${name}">${zeichen(p,17)}<span class="kurz">${name}</span></a>
      </div>`
      if (zeile.vorlage!==kopf) {
        zeile.vorlage=kopf
        zeile.innerHTML=kopf+`<div class="projektinhalt" id="baum-${p.id}" hidden></div>`
      }
      if (liste.children[i]!==zeile) liste.insertBefore(zeile,liste.children[i]||null)
      const key=rubrikSchluessel(p.id)
      aktualisieren(p,zeile,automatisch===key || manuell.has(key))
    }
    for (const el of alt.values()) el.remove()
    if (wechsel && aktiv) {
      if (liste.hidden) rubrikUmschalten($('[aria-controls="liste-projekte"]'))
      const ast=bereich(aktiv)
      const ziel=ast?.querySelector('[aria-current]') || ast?.previousElementSibling
      ziel?.scrollIntoView({block:'nearest'})
    }
    return aktiv
  }
  return {anzeigen,aufklappen}
})()
