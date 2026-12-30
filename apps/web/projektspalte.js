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
  function aufklappen(f) {
    for (const key of [['projekt',f.projekt,f.abschnitt||''],['frage',f.id]]) {
      gefaltet.delete(rubrikSchluessel('baum:'+JSON.stringify(key)))
    }
    try {sessionStorage.setItem('mitte-navigation',JSON.stringify([...gefaltet]))} catch {}
  }
  function falter(schluessel,name,inhalt,link='') {
    const key='baum:'+JSON.stringify(schluessel)
    const offen=!gefaltet.has(rubrikSchluessel(key))
    const ziel='zweig-'+encodeURIComponent(key)
    const titel=text(name)
    return `<div class="ast">
      <div class="astkopf">
        <button data-aktion="rubrik" class="aufklappen" data-wert="${text(key)}" aria-label="${titel}"
          aria-controls="${ziel}" aria-expanded="${offen}">${icon('rechts',14)}${link?'':`<span class="kurz">${titel}</span>`}</button>
        ${link}
      </div>
      <div class="zweige" id="${ziel}" ${offen?'':'hidden'}>${inhalt}</div>
    </div>`
  }
  function zeile(ziel,titel,aktiv,motiv) {
    return `<a href="${ziel}" title="${text(titel)}" ${aktiv?'aria-current="page"':''}>
      ${motiv}<span class="kurz">${text(titel)}</span></a>`
  }
  function eintraege(p,liste) {
    const gruppen=Map.groupBy(liste,f=>f.abschnitt||'')
    const auftraege=Map.groupBy(aufgaben.filter(a=>a.projekt===p.id && a.unterchat && a.status!=='abgelehnt'),a=>a.frage)
    function thread(f) {
      const nr=seite==='frage' && id===f.id?unterchat.nummer(f):null
      const link=zeile('/os/frage/'+f.id+'?aus=projekt/'+p.id+'/fragen',f.titel,nr===0,icon('diskussion',16))
      const aufgabenJeZweig=Map.groupBy(auftraege.get(f.id)||[],a=>a.unterchat)
      const plus=taste('chat-neu','plus','Unterchat anlegen: '+text(f.titel),f.id)
      const zweige=(f.unterchats||[]).map(chat=>{
        const kinder=aufgabenJeZweig.get(chat.id)||[]
        const stift=unterchat.darfBenennen(f,chat,profil().name)?
          taste('chat-name','stift','Umbenennen: '+text(chat.name),f.id+':'+chat.id):''
        return `<div class="chateintrag">${zeile(unterchat.pfad(f,chat.id),chat.name,nr===chat.id,icon('chat',14))}${stift}</div>`+
          kinder.map(a=>zeile('/os/aufgabe/'+a.id+'?aus=frage/'+f.id,kuerzel(a)+' · '+a.titel,
            seite==='aufgabe' && id===a.id,aufgabenSymbol(a.status))).join('')
      }).join('')
      return zweige?falter(['frage',f.id],f.titel,zweige,link+plus):`<div class="astkopf blatt">${link}${plus}</div>`
    }
    const kopf=`<div class="spaltenkopf"><a class="kurz" href="/os/projekt/${p.id}/fragen">${text(p.titel)}</a>
      <a class="symbol" href="/os/frage/neu/${p.id}?aus=projekt/${p.id}/fragen" aria-label="Neuer Thread" title="Neuer Thread">${icon('plus',17)}</a></div>`
    return kopf+[...gruppen].map(([name,fragen])=>
      falter(['projekt',p.id,name],name||'Ohne Abschnitt',fragen.map(thread).join(''))).join('')+
      `<a class="archiv" href="/os/abgeschlossen/${p.id}">${icon('verlauf',15)} Abgeschlossen</a>`
  }
  function anzeigen() {
    const a=seite==='aufgabe'?aufgaben.find(a=>a.id===id):null
    const ursprung=seite==='aufgabe' && id==='neu' && reiter?.startsWith('aus-')?findeFrage(reiter.slice(4)):null
    const p=seite==='projekt' || seite==='frage'?projekt:
      seite==='abgeschlossen'?findeProjekt(id):findeProjekt(a?.projekt||ursprung?.projekt)
    const liste=!profil().staging && p?fragen.filter(f=>f.projekt===p.id && !f.vorstellung && !istAbgeschlossen(f)):[]
    if (!liste.length) {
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
