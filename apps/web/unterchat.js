// Bestehende Zweige behalten ihre Beitragsnummer. Ein leer angelegter
// Unterchat erhält eine feste Kennung, unabhängig vom Namen oder ersten Beitrag.
const unterchat=(()=>{
  const kennung=id=>typeof id==='string' && /^u-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)
  const finden=(f,id)=>f?.unterchats?.find(c=>c.id===id)
  const titel=(f,id)=>finden(f,id)?.name || 'Unterchat '+id
  const normal=name=>name.normalize('NFC').toLowerCase()
  function wurzel(f,nr) {
    if (!f?.projekt || f.vorstellung) return false
    if (kennung(nr)) return !!finden(f,nr)
    const b=Number.isSafeInteger(nr) && nr>0 && f.beitraege[nr-1]
    return !!b && b.antwortAuf===undefined && b.unterchat===undefined
  }
  function zweig(beitraege,nr) {
    const sichtbar=new Set()
    beitraege.forEach((b,i)=>{
      if (i+1===nr || b.unterchat===nr || sichtbar.has(b.antwortAuf)) sichtbar.add(i+1)
    })
    return sichtbar
  }
  function darfBenennen(f,chat,ich) {
    return !chat || chat.person===ich || f.person===ich
  }
  function namenFehler(name,liste,id) {
    if (typeof name!=='string' || !name.trim() || name!==name.trim() || name.length>60 || /[\p{Cc}]/u.test(name))
      return 'Gib einen Namen mit 1 bis 60 Zeichen ein.'
    if (liste.some(c=>c.id!==id && normal(c.name)===normal(name))) return 'Diesen Namen gibt es in diesem Thread bereits.'
  }
  function chatsGueltig(f,alt,ich,aktive) {
    const liste=f.unterchats===undefined?[]:f.unterchats
    if (!Array.isArray(liste) || (alt?.unterchats?.length||0)>liste.length) return false
    if ((liste.length || f.beteiligte) && (!f.projekt || f.vorstellung ||
        alt && (alt.projekt!==f.projekt || alt.person!==f.person))) return false
    const ende=alt?.verlauf?.at(-1)
    const zu=ende?.ergebnis || ende?.abgeschlossen
    function mitglieder(neu=[],vorher=[]) {
      return Array.isArray(neu) && new Set(neu).size===neu.length &&
        vorher.every((id,i)=>neu[i]===id) && neu.slice(vorher.length).every(id=>!zu && aktive.has(id))
    }
    if (!mitglieder(f.beteiligte,alt?.beteiligte)) return false
    const ids=new Set(),namen=new Set()
    for (const [i,c] of liste.entries()) {
      if (!c || Object.keys(c).some(k=>!['id','name','person','beteiligte'].includes(k)) ||
          (!kennung(c.id) && !wurzel(f,c.id)) || ids.has(c.id) || namenFehler(c.name,[]) || namen.has(normal(c.name))) return false
      ids.add(c.id)
      namen.add(normal(c.name))
      const bisher=alt?.unterchats?.[i]
      if (!mitglieder(c.beteiligte,bisher?.beteiligte)) return false
      if (!bisher) {
        if (zu || c.person!==ich) return false
      } else if (c.id!==bisher.id || c.person!==bisher.person ||
          c.name!==bisher.name && (zu || !darfBenennen(alt,bisher,ich))) return false
    }
    return f.beitraege.every(b=>b.unterchat===undefined ||
      (kennung(b.unterchat) && ids.has(b.unterchat) && b.antwortAuf===undefined))
  }
  function gueltig(alt,neu,ich) {
    const vorher=new Map(alt?.fragen.map(f=>[f.id,f]))
    const fragen=new Map(neu.fragen.map(f=>[f.id,f]))
    const aufgaben=new Map(alt?.aufgaben.map(a=>[a.id,a]))
    const projekte=new Set(neu.projekte.map(p=>p.id))
    const aktive=new Set((neu.konten||[]).filter(k=>k.status==='aktiv' && Number.isSafeInteger(k.konto)).map(k=>k.konto))
    for (const f of vorher.values()) if ((f.unterchats?.length || f.beteiligte?.length) && !fragen.has(f.id)) return false
    for (const f of neu.fragen) {
      const basis=vorher.get(f.id)
      if (!chatsGueltig(f,basis,ich,aktive) || (f.unterchats?.length || f.beteiligte) && !projekte.has(f.projekt)) return false
      if (basis && basis.abschnitt!==f.abschnitt) return false
      if (f.abschnitt===undefined) continue
      if (typeof f.abschnitt!=='string' || !f.abschnitt.trim() || f.abschnitt!==f.abschnitt.trim() ||
          f.abschnitt.length>60 || f.vorstellung || !projekte.has(f.projekt) ||
          (basis?basis.projekt!==f.projekt:f.person!==ich)) return false
    }
    for (const a of neu.aufgaben) {
      const basis=aufgaben.get(a.id)
      if (basis && basis.unterchat!==a.unterchat) return false
      if (a.unterchat===undefined) continue
      const f=fragen.get(a.frage)
      if (!wurzel(f,a.unterchat) || a.projekt!==f.projekt || !projekte.has(a.projekt)) return false
      if (basis) {
        if (basis.frage!==a.frage || basis.projekt!==a.projekt) return false
      } else if (a.erstelltVon!==ich || (alt && !wurzel(vorher.get(a.frage),a.unterchat))) return false
    }
    return true
  }
  function nummer(f) {
    if (profil().staging || !f?.projekt || f.vorstellung) return 0
    const wert=new URLSearchParams(location.search).get('unterchat')
    if (wert===null) return 0
    if (kennung(wert)) return wurzel(f,wert)?wert:-1
    return /^[1-9]\d*$/.test(wert) && wurzel(f,Number(wert))?Number(wert):-1
  }
  function zuordnung(f,nr) {
    const p=findeProjekt(f.projekt)
    if (!p || profil().staging) return {}
    const {a,t}=kanalplan.ort(kanalplan.lesen(p,fragen),f.id,nr)
    return {abschnitt:a?.name,thread:t && findeFrage(t.id),t}
  }
  function gruppen(liste,projektId) {
    if (profil().staging) return fragenliste(liste,'Keine offenen Fragen',projektId)
    const p=findeProjekt(projektId)
    const offen=new Map(liste.map(f=>[f.id,f]))
    return kanalplan.lesen(p,fragen).map(a=>{
      const kinder=a.threads.map(t=>offen.get(t.id)).filter(Boolean)
      return abschnitt(text(a.name))+fragenliste(kinder,'Noch keine Threads',projektId)
    }).join('') || '<p class="leer">Hier gibt es noch keine Threads.</p>'
  }
  function eingabe(projektId,wert='') {
    if (profil().staging || !projektId || !findeProjekt(projektId)) return ''
    const plan=kanalplan.lesen(findeProjekt(projektId),fragen)
    const namen=plan.map(a=>a.name)
    const ziel=new URLSearchParams(location.search).get('abschnitt')
    if (!wert && ziel) wert=plan.find(a=>a.id===ziel)?.name||''
    return `<label>Abschnitt im Projekt (optional)
      <input name="abschnitt" list="abschnitte" autocomplete="off" maxlength="60" placeholder="Wählen oder neu benennen" value="${text(wert)}">
      <datalist id="abschnitte">${[...namen].map(n=>`<option value="${text(n)}"></option>`).join('')}</datalist>
    </label>`
  }
  function pfad(f,nr) {
    return '/os/frage/'+f.id+'?unterchat='+nr+'&amp;aus=projekt/'+f.projekt+'/fragen'
  }
  function fenster(titel,inhalt,aktion) {
    const d=document.createElement('dialog')
    d.className='umfragedialog chatmenue'
    d.setAttribute('aria-labelledby','chat-dialogtitel')
    d.innerHTML=`<form><h2 id="chat-dialogtitel">${titel}</h2>${inhalt}
      <p class="umfragefehler" role="alert"></p>
      <div class="aktionen"><button type="button" class="weiter">Abbrechen</button>
        <button type="submit" class="primaer">${aktion}</button></div></form>`
    document.body.append(d)
    d.querySelector('.weiter').onclick=()=>d.close()
    d.onclose=()=>d.remove()
    d.showModal()
    return d
  }
  function dialog(f,nr) {
    if (!f?.projekt || profil().staging || f.vorstellung || istAbgeschlossen(f)) return
    const alt=finden(f,nr)
    if (!darfBenennen(f,alt,profil().name)) return
    const d=fenster(alt?'Unterchat umbenennen':'Neuer Unterchat',
      `<p class="leise">${text(f.titel)}</p>
      <label>Name<input name="titel" autocomplete="off" autofocus required maxlength="60"
        placeholder="z. B. Profilbilder" value="${alt?text(alt.name):''}"></label>`,alt?'Speichern':'Anlegen')
    const feld=d.querySelector('input')
    feld.select()
    d.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const name=feld.value.trim().normalize('NFC')
      const {t}=zuordnung(f,nr)
      const doppelt=t?.chats.some(k=>{
        if (k===kanalplan.key(f.id,nr)) return false
        const [quelle,wert]=k.split(':')
        return normal(titel(findeFrage(quelle),Number(wert)||wert))===normal(name)
      })
      const fehler=doppelt?'Diesen Namen gibt es in diesem Thread bereits.':namenFehler(name,f.unterchats||[],nr)
      if (fehler) {
        d.querySelector('[role=alert]').textContent=fehler
        return feld.focus()
      }
      const key=nr || 'u-'+neuId()
      if (alt) alt.name=name
      else (f.unterchats??=[]).push({id:key,name,person:profil().name})
      d.close()
      sichern()
      if (alt) zeichnen(true)
      else {
        projektspalte.aufklappen(f)
        navigieren('frage/'+f.id+'?unterchat='+key+'&aus=projekt/'+f.projekt+'/fragen')
        $('#beitrag textarea')?.focus()
      }
    }
  }
  function personen(objekt) {
    return daten.konten.filter(k=>k.konto && k.status==='aktiv' &&
      (k.name===objekt.person || objekt.beteiligte?.includes(k.konto)))
  }
  function mitgliederKnopf(f,chat) {
    if (!f?.projekt || f.vorstellung || profil().staging || istAbgeschlossen(f)) return ''
    const leute=personen(chat||f)
    const namen=leute.map(k=>k.name).join(', ')
    return `<button class="chatleute" type="button" data-aktion="chat-mitglieder" aria-haspopup="dialog"
      title="${text(namen)} · Mitglieder hinzufügen" aria-label="Mitglieder hinzufügen">
      ${leute.slice(0,3).map(k=>bild(k.name)).join('')}${leute.length>3?'+'+(leute.length-3):''}${icon('plus',15)}</button>`
  }
  function mitglieder(f) {
    if (!f?.projekt || f.vorstellung || profil().staging || istAbgeschlossen(f)) return
    const nr=nummer(f),objekt=nr?finden(f,nr):f
    if (!objekt) return hinweis('Gib diesem Unterchat zuerst einen Namen.')
    const dabei=new Set(personen(objekt).map(k=>k.konto))
    const konten=daten.konten.filter(k=>k.konto && k.status==='aktiv')
    const d=fenster('Mitglieder hinzufügen',`
      <p class="leise">${text(nr?objekt.name:f.titel)}</p>
      <input type="search" aria-label="Mitglieder suchen" placeholder="Name suchen" autofocus>
      <div class="chatwahl">${konten.map(k=>`<label>${bild(k.name)}<span>${text(k.name)}</span>
        ${dabei.has(k.konto)?'<small>Dabei</small>':`<input type="checkbox" value="${k.konto}">`}</label>`).join('')}
        <p hidden>Keine passenden Mitglieder</p></div><small role="status"></small>
        <small>Keine Einladung. Wer den Thread lesen kann, bleibt unverändert.</small>`,'Hinzufügen')
    d.classList.add('leutemenue')
    const anker=$('.chatleute').getBoundingClientRect()
    if (innerWidth>600 && innerHeight-anker.bottom>d.offsetHeight+24) {
      d.style.margin='0'
      d.style.top=(anker.bottom+8)+'px'
      d.style.left=Math.max(12,Math.min(innerWidth-d.offsetWidth-12,anker.right-d.offsetWidth))+'px'
    }
    d.addEventListener('click',e=>{
      if (e.target!==d) return
      const r=d.getBoundingClientRect()
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) d.close()
    })
    const suche=d.querySelector('input[type=search]'),knopf=d.querySelector('[type=submit]')
    const auswahl=()=>Array.from(d.querySelectorAll('input:checked'),e=>Number(e.value))
    function filtern() {
      const liste=auswahl()
      knopf.disabled=!liste.length
      knopf.textContent=liste.length?'Hinzufügen ('+liste.length+')':'Hinzufügen'
      d.querySelector('[role=status]').textContent=liste.length?'Ausgewählt: '+konten.filter(k=>liste.includes(k.konto)).map(k=>k.name).join(', '):''
      const zeilen=Array.from(d.querySelectorAll('label'))
      zeilen.forEach((el,i)=>el.hidden=!normal(konten[i].name).includes(normal(suche.value.trim())))
      d.querySelector('.chatwahl p').hidden=zeilen.some(el=>!el.hidden)
    }
    d.oninput=filtern
    filtern()
    d.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      if (knopf.disabled) return
      ;(objekt.beteiligte??=[]).push(...auswahl())
      d.close()
      sichern()
      zeichnen(true)
    }
  }
  function verweis(f,beitrag,nr,geschlossen) {
    if (profil().staging || !f?.projekt || f.vorstellung || beitrag.antwortAuf) return ''
    const key=beitrag.unterchat||nr
    const chat=finden(f,key)
    if (!chat) return geschlossen?'':knopf('chat-beginnen',icon('plus',14)+' Unterchat',nr,'antwort')
    return `<a class="unterchat" href="${pfad(f,key)}">${text(chat.name)} ${icon('rechts',14)}</a>`
  }
  function verknuepfungen(f) {
    const {t}=kanalplan.ort(kanalplan.lesen(findeProjekt(f.projekt),fragen),f.id)
    if (!t?.chats.length) return ''
    return '<div class="threadchats">'+t.chats.map(k=>{
      const [quelle,wert]=k.split(':'),nr=Number(wert)||wert
      const quelleFrage=findeFrage(quelle)
      return `<a class="weiter" href="${pfad(quelleFrage,nr)}">${icon('chat',15)}${text(titel(quelleFrage,nr))}</a>`
    }).join('')+'</div>'
  }
  function ansicht(f,nr) {
    const chat=finden(f,nr)
    const {thread}=zuordnung(f,nr)
    const verschoben=thread && thread.id!==f.id
    const zurueck=`<a class="weiter" href="/os/frage/${f.id}?aus=projekt/${f.projekt}/fragen${nr>0?'&amp;kommentar='+nr:''}">${verschoben?'Zum Ursprung':'Zum ganzen Thread'} ${icon('rechts',16)}</a>`
    if (nr<0) return kopf('Unterchat nicht gefunden')+zurueck
    const liste=aufgaben.filter(a=>a.frage===f.id && a.unterchat===nr && a.status!=='abgelehnt')
    const ziel=ausListe('aufgabe/neu/aus-'+f.id)+'&amp;unterchat='+nr
    const links=liste.map(a=>`<a class="zweigaufgabe" href="/os/aufgabe/${a.id}?aus=frage/${f.id}" title="${text(a.titel)}">
      ${aufgabenSymbol(a.status)} <span class="nummer">${kuerzel(a)}</span><strong class="kurz">${text(a.titel)}</strong></a>`).join('')
    const stift=!istAbgeschlossen(f) && darfBenennen(f,chat,profil().name)?taste('chat-name','stift','Unterchat umbenennen'):''
    return kopf(text(titel(f,nr)),stift+(chat?mitgliederKnopf(f,chat):''))+
      `<div class="zweigkopf">${verschoben?`<a class="weiter" href="/os/frage/${thread.id}">${text(thread.titel)}</a>`:''}${zurueck}
        <a class="weiter" href="/os/${ziel}">${icon('plus',15)} Aufgabe erstellen</a></div>
      ${links}`+
      diskussionsverlauf(f.beitraege,true,istAbgeschlossen(f),zweig(f.beitraege,nr))
  }
  return {verknuepfungen,zuordnung,fenster,wurzel,zweig,gueltig,nummer,gruppen,eingabe,pfad,ansicht,verweis,finden,titel,namenFehler,darfBenennen,mitgliederKnopf,dialog,mitglieder}
})()

if (typeof module!=='undefined') module.exports=unterchat
