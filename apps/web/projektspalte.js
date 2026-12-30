// Zweite Navigation nur für lokale Projekte. Auf kleinen Fenstern zieht
// derselbe Baum in die vorhandene ausklappbare Leiste um.
const projektspalte=(()=>{
  const schmal=matchMedia('(max-width: 960px)')
  const spalte=document.createElement('nav')
  spalte.id='projektspalte'
  spalte.setAttribute('aria-label','Projektgespräche')
  let stand=''
  function einsetzen() {
    if (schmal.matches) {
      const gruppen=$('#navigation .gruppen')
      if (gruppen && spalte.parentElement!==gruppen) gruppen.prepend(spalte)
    } else if (spalte.parentElement!==document.body) $('#navigation').after(spalte)
  }
  schmal.addEventListener('change',()=>{if (spalte.isConnected) einsetzen()})
  let aktuell,zug
  function aufklappen(f) {
    const p=findeProjekt(f.projekt)
    const {a}=kanalplan.ort(kanalplan.lesen(p,fragen),f.id)
    for (const key of [['projekt',f.projekt,a?.id],['frage',f.id]]) {
      gefaltet.delete(rubrikSchluessel('baum:'+JSON.stringify(key)))
    }
    try {sessionStorage.setItem('mitte-navigation',JSON.stringify([...gefaltet]))} catch {}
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
  function eintraege(p,liste) {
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
      const link=zeile('/os/frage/'+f.id+'?aus=projekt/'+p.id+'/fragen',f.titel,aktiv,icon('diskussion',16),'thread',f.id)
      const plus=taste('chat-neu','plus','Unterchat anlegen: '+text(f.titel),f.id)
      const zweige=t.chats.map(chatzeile).join('')
      return zweige?falter(['frage',f.id],f.titel,zweige,link,plus):
        `<div class="astkopf blatt" data-ablage="thread" data-thread="${f.id}" data-id="${f.id}">${link}${plus}</div>`
    }
    const neu='/os/frage/neu/'+p.id+'?aus=projekt/'+p.id+'/fragen'
    const kopf=`<div class="spaltenkopf"><a class="kurz" href="/os/projekt/${p.id}/fragen">${text(p.titel)}</a>
      <a class="symbol" href="${neu}" aria-label="Neuer Thread" title="Neuer Thread">${icon('plus',17)}</a></div>`
    return kopf+plan.map(a=>{
      const kinder=a.threads.map(thread).join('')
      const name=text(a.name)
      const plus=`<a class="symbol" href="${neu}&amp;abschnitt=${a.id}" aria-label="Thread in ${name} anlegen" title="Thread in ${name} anlegen">${icon('plus',15)}</a>`
      const leer=`<a class="erster-thread" data-ablage="abschnitt" data-id="${a.id}" href="${neu}&amp;abschnitt=${a.id}">Thread anlegen</a>`
      return falter(['projekt',p.id,a.id],a.name,kinder||leer,'',taste('abschnitt-name','stift','Abschnitt umbenennen: '+name,a.id)+plus)
    }).join('')+
      knopf('abschnitt-neu',icon('plus',14)+' Abschnitt anlegen','','abschnitt-neu')+
      `<a class="archiv" href="/os/abgeschlossen/${p.id}">${icon('verlauf',15)} Abgeschlossen</a>`
  }
  function benennen(id) {
    const p=aktuell,plan=kanalplan.lesen(p,fragen)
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
      if (!alt) spalte.querySelector('[data-abschnitt="'+plan.at(-1).id+'"] a')?.focus()
    }
  }
  function bewegen({art,id,projekt},nach,vor) {
    const p=aktuell
    if (!p || p.id!==projekt) return
    const plan=kanalplan.lesen(p,fragen)
    if (!kanalplan.verschieben(plan,art,id,nach,vor)) return
    const probe={...p,kanalplan:plan}
    if (!kanalplan.gueltig({projekte:[p]},{projekte:[probe],fragen})) return hinweis('Im Ziel gibt es bereits einen Unterchat mit diesem Namen.')
    p.kanalplan=plan
    const f=findeFrage(art==='thread'?id:nach)
    aufklappen(f)
    sichern()
    zeichnen(true)
    spalte.querySelector('[data-art="'+art+'"][data-id="'+id+'"]')?.focus({preventScroll:true})
  }
  function position(e) {
    if (!zug) return
    const ziel=e.target.closest('[data-ablage]')
    if (!ziel) return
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
  function abwaehlen() {
    spalte.querySelectorAll('[data-marke]').forEach(el=>delete el.dataset.marke)
  }
  const quelle=el=>({art:el.dataset.art,id:el.dataset.id,projekt:aktuell.id})
  spalte.ondragstart=e=>{
    const el=e.target.closest('[data-art]')
    if (!el) return e.preventDefault()
    zug=quelle(el)
    e.dataTransfer.effectAllowed='move'
    e.dataTransfer.setData('text/plain',el.title)
  }
  spalte.ondragover=e=>{
    abwaehlen()
    const ort=position(e)
    if (!ort) return
    e.preventDefault()
    e.dataTransfer.dropEffect='move'
    ort.ziel.dataset.marke=ort.art
  }
  spalte.ondragend=()=>{zug=null;abwaehlen()}
  spalte.ondrop=e=>{
    e.preventDefault()
    const ort=position(e),start=zug
    spalte.ondragend()
    if (ort) bewegen(start,ort.nach,ort.vor)
  }
  function verschiebemenue(e) {
    const el=e.target.closest('[data-art]')
    if (!el) return
    e.preventDefault()
    const start=quelle(el),plan=kanalplan.lesen(aktuell,fragen)
    const ziele=start.art==='thread'?plan:plan.flatMap(a=>a.threads.map(t=>findeFrage(t.id)).filter(f=>!istAbgeschlossen(f)))
    const d=unterchat.fenster('Verschieben',`<p>${text(el.title)}</p><label>${start.art==='thread'?'Abschnitt':'Thread'}
      <select name="ziel">${ziele.map(z=>option(z.id,z.name||z.titel,'')).join('')}</select></label>`,'Verschieben')
    const form=d.querySelector('form')
    auswahlGestalten([form.elements.ziel])
    form.onsubmit=e=>{e.preventDefault();d.close();bewegen(start,form.elements.ziel.value)}
  }
  spalte.oncontextmenu=verschiebemenue
  spalte.onkeydown=e=>{if (e.key==='F10' && e.shiftKey) verschiebemenue(e)}
  spalte.onclick=e=>{
    const knopf=e.target.closest('[data-aktion]')
    if (!knopf || !['abschnitt-neu','abschnitt-name'].includes(knopf.dataset.aktion)) return
    e.stopPropagation()
    benennen(knopf.dataset.wert)
  }
  function anzeigen() {
    const a=seite==='aufgabe'?aufgaben.find(a=>a.id===id):null
    const ursprung=seite==='aufgabe' && id==='neu' && reiter?.startsWith('aus-')?findeFrage(reiter.slice(4)):null
    const p=seite==='frage' && id==='neu'?findeProjekt(reiter):
      seite==='projekt' || seite==='frage'?projekt:
      seite==='abgeschlossen'?findeProjekt(id):findeProjekt(a?.projekt||ursprung?.projekt)
    const liste=!profil().staging && p?fragen.filter(f=>f.projekt===p.id && !f.vorstellung && !istAbgeschlossen(f)):[]
    aktuell=p
    if (profil().staging || !p || reiter==='bearbeiten') {
      spalte.remove()
      stand=''
      return
    }
    einsetzen()
    const html=eintraege(p,liste)
    if (html!==stand) {
      const fokus=spalte.contains(document.activeElement)?document.activeElement:null
      const oben=spalte.scrollTop
      spalte.innerHTML=stand=html
      if (fokus) Array.from(spalte.querySelectorAll('button,a')).find(e=>
        fokus.href?e.href===fokus.href:e.dataset.wert===fokus.dataset.wert)?.focus({preventScroll:true})
      spalte.scrollTop=oben
    }
    markiereMenue($('#navigation'),'projekt/'+p.id)
  }
  return {anzeigen,aufklappen}
})()
