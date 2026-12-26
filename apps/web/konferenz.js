;(async()=>{
  const holen=id=>document.getElementById(id)
  const id=location.pathname.split('/').at(-1)
  const headers={'X-Mitte-Profil':document.body.dataset.konto}
  const pfad='/api/termine/'+id
  const melden=s=>{holen('status').textContent=s}
  const beitreten=holen('beitreten')
  const laden=async()=>{
    const r=await fetch(pfad,{headers})
    if (!r.ok) throw new Error()
    return r.json()
  }
  let termin
  try { termin=await laden() } catch { return melden('Der Termin ist nicht verfügbar.') }
  const konto=Number(headers['X-Mitte-Profil'])
  const profile=new Map(JSON.parse(decodeURIComponent(document.body.dataset.profile||'[]')).map(p=>[p.konto,p]))
  const symbol=pfad=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${pfad}"/></svg>`
  const mikrofon=symbol('M9 5a3 3 0 016 0v6a3 3 0 01-6 0z M5 10v1a7 7 0 0014 0v-1 M12 18v4')
  const lautlos=symbol('M9 5a3 3 0 016 0v5 M9 9v2a3 3 0 004.4 2.6 M5 10v1a7 7 0 0012 4.9 M19 12v-2 M12 18v4 M2 2l20 20')
  const kamera=symbol('M4 5h10a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V7a2 2 0 012-2z M16 10l6-4v12l-6-4')
  const ohneBild=symbol('M9 5h5a2 2 0 012 2v3l6-4v12l-3-2 M16 16v1a2 2 0 01-2 2H4a2 2 0 01-2-2V7a2 2 0 012-2h1 M2 2l20 20')
  const teilen=symbol('M7 18H4a2 2 0 01-2-2V6a2 2 0 012-2h16a2 2 0 012 2v10a2 2 0 01-2 2h-3 M12 21V9 M8 13l4-4 4 4')
  const telefon=symbol('M2 13c4-6 16-6 20 0v3a1 1 0 01-1.3 1l-4-1.4a1 1 0 01-.7-1v-1.8a14 14 0 00-8 0v1.8a1 1 0 01-.7 1l-4 1.4A1 1 0 012 16z')
  holen('verlassen').innerHTML=holen('aufgelegt').innerHTML=telefon
  holen('stumm').innerHTML=lautlos
  const einstieg=holen('einstieg')
  const eigenbild=holen('eigenbild')
  const hinweis=holen('hinweis')
  function bild(nr,name) {
    const kreis=document.createElement('span')
    kreis.className='portrait'
    kreis.setAttribute('aria-hidden','true')
    kreis.dataset.farbe=String(nr%5)
    kreis.textContent=name.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase()
    const foto=profile.get(nr)?.foto
    if (/^[a-f0-9]{16}$/.test(foto)) {
      const img=new Image()
      img.alt=''
      img.onload=()=>kreis.replaceChildren(img)
      img.onerror=()=>img.remove()
      img.src='/api/bilder/'+foto
      kreis.append(img)
    }
    return kreis
  }
  function details() {
    holen('zurueck').href=holen('termin').href='/os/termine/'+termin.id
    holen('titel').textContent=holen('raumtitel').textContent=termin.titel
    document.title=termin.titel+' · MITTE Video'
    const zeit=new Date(termin.zeit)
    holen('zeit').dateTime=zeit.toISOString()
    holen('zeit').textContent=zeit.toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'short',year:'numeric'})
      .replace(',','').replace(/\. (?=\d{4}$)/,' ')+' · '+
      zeit.toLocaleTimeString('de-DE',{timeStyle:'short'}).replace(/^0/,'').replace(/:00$/,'')+' Uhr · '+termin.dauer+' Min'
    for (const nr of termin.kreis) {
      const name=profile.get(nr)?.name??'Ehemaliges Mitglied'
      const zeile=document.createElement('li')
      zeile.append(bild(nr,name),name)
      if (nr===konto) {
        holen('vorschau').prepend(bild(nr,name))
        holen('eigenname').textContent=name
        const du=document.createElement('span')
        du.textContent='(du)'
        zeile.append(du)
      }
      holen('personen').append(zeile)
    }
    const q=termin.quelle
    const ziel={frage:'Zur Diskussion',aufgabe:'Zur Aufgabe',wissen:'Zum Artikel'}[q?.art]
    if (ziel) {
      holen('quelle').href='/os/'+q.art+'/'+q.id
      holen('quelle').textContent=ziel+' →'
      holen('quelle').hidden=false
    }
  }
  details()
  if (termin.abgesagt) return melden('Dieser Termin wurde abgesagt.')
  if (!window.LivekitClient) return melden('Der Videodienst konnte nicht geladen werden.')
  const {Room,RoomEvent,Track}=window.LivekitClient
  const raum=new Room({adaptiveStream:true,dynacast:true})
  const ich=raum.localParticipant
  const runde=holen('runde')
  const kacheln=new Map(),spuren=new Map()
  let fokus=null,seite=0,ersatz=null
  function anordnen() {
    const quer=innerWidth>innerHeight
    const andere=[...kacheln.values()].filter(k=>k!==fokus)
    const proSeite=fokus?(quer?Math.max(1,Math.min(4,Math.floor(runde.clientHeight/130))):innerWidth<500?2:3):
      (innerWidth<680 || innerHeight<500?4:9)
    const seiten=Math.max(1,Math.ceil(andere.length/proSeite))
    seite=Math.max(0,Math.min(seite,seiten-1))
    const sichtbar=andere.slice(seite*proSeite,(seite+1)*proSeite)
    holen('seiten').hidden=seiten===1
    holen('seiten').querySelector('span').textContent=(seite+1)+' von '+seiten
    holen('vorher').disabled=seite===0
    holen('nachher').disabled=seite>=seiten-1
    runde.classList.toggle('fokus',!!fokus && sichtbar.length>0)
    const n=sichtbar.length
    const spalten=n<2?1:n===2?(quer?2:1):n<=4?2:quer?3:n<=6?2:3
    runde.style.setProperty('--spalten',fokus?1:spalten)
    runde.style.setProperty('--anzahl',Math.max(1,n))
    for (const k of kacheln.values()) {
      const gross=k===fokus
      k.hidden=!gross && !sichtbar.includes(k)
      k.classList.toggle('gross',gross)
      const taste=k.querySelector('[data-fokus]')
      taste.hidden=kacheln.size<2
      taste.setAttribute('aria-pressed',String(gross))
      benennen(taste,gross?'Galerie anzeigen':'In den Fokus nehmen',k)
    }
  }
  holen('vorher').onclick=()=>{seite--;anordnen()}
  holen('nachher').onclick=()=>{seite++;anordnen()}
  addEventListener('resize',anordnen)
  function benennen(taste,titel,k) {
    taste.title=titel
    taste.setAttribute('aria-label',titel+' · '+k.getAttribute('aria-label'))
  }
  function vollbildAktualisieren() {
    for (const k of kacheln.values()) {
      const voll=k===document.fullscreenElement || k===ersatz
      k.classList.toggle('fuellend',k===ersatz)
      const taste=k.querySelector('[data-vollbild]')
      taste.setAttribute('aria-pressed',String(voll))
      benennen(taste,voll?'Vollbild verlassen':'Vollbild',k)
    }
  }
  document.addEventListener('fullscreenchange',vollbildAktualisieren)
  addEventListener('keydown',e=>{
    if (e.key==='Escape' && ersatz) {ersatz=null;vollbildAktualisieren()}
  })
  async function vollbild(k) {
    if (ersatz) ersatz=null
    else if (document.fullscreenElement) await document.exitFullscreen().catch(()=>{})
    else {
      try { await k.requestFullscreen() }
      catch { if (k.isConnected) ersatz=k }
    }
    vollbildAktualisieren()
  }
  function kachel(p,freigabe=false) {
    const id=(freigabe?'bildschirm:':'kamera:')+p.identity
    if (kacheln.has(id)) return kacheln.get(id)
    const k=document.createElement('section')
    const nr=Number(p.identity.replace(/^mitglied-/,''))
    const name=profile.get(nr)?.name||p.name||'Mitglied'
    k.className=freigabe?'kachel freigabe':'kachel'
    k.innerHTML=`<footer class="name"><span class="stumm">${freigabe?teilen:lautlos}</span><span class="text"></span></footer>
      <div class="aktionen"><button data-fokus>${symbol('M4 5h16v14H4z M14 5v14 M14 12h6')}</button>
      <button data-vollbild>${symbol('M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5')}</button></div>`
    if (!freigabe) k.prepend(bild(nr,name))
    if (p===ich && !freigabe) k.classList.add('eigen')
    const label=(freigabe?'Bildschirm · ':'')+name+(p===ich?' (du)':'')
    k.querySelector('footer .text').textContent=label
    k.setAttribute('aria-label',label)
    k.querySelector('[data-fokus]').onclick=()=>{fokus=fokus===k?null:k;seite=0;anordnen()}
    k.querySelector('[data-vollbild]').onclick=()=>vollbild(k)
    k.ondblclick=e=>{if (!e.target.closest('button')) void vollbild(k)}
    kacheln.set(id,k)
    runde.append(k)
    if (freigabe) {fokus=k;seite=0}
    anordnen()
    vollbildAktualisieren()
    return k
  }
  function person(p) { if (!ende) { kachel(p); beschriften() } }
  function loeschen(k) {
    if (!k) return
    if (ersatz===k) ersatz=null
    for (const [id,el] of kacheln) if (el===k) kacheln.delete(id)
    k.remove()
    if (fokus===k) fokus=[...kacheln.values()].find(el=>el.classList.contains('freigabe'))??null
    anordnen()
  }
  function zeigen(spur,p) {
    if (!spur || ende || spuren.has(spur) || p===ich && spur.kind===Track.Kind.Audio) return
    const medium=spur.attach()
    if (p===ich) medium.muted=true
    const bildschirm=spur.source===Track.Source.ScreenShare
    const feld=spur.kind===Track.Kind.Audio?holen('audio'):kachel(p,bildschirm)
    medium.playsInline=true
    if (feld!==holen('audio')) medium.hidden=!!spur.isMuted
    feld.prepend(medium)
    spuren.set(spur,{p,medium,feld,bildschirm})
  }
  function entfernen(spur) {
    const eintrag=spuren.get(spur)
    if (!eintrag) return
    spuren.delete(spur)
    spur.detach(eintrag.medium)
    eintrag.medium.remove()
    if (eintrag.bildschirm && !eintrag.feld.querySelector('video')) loeschen(eintrag.feld)
  }
  function weg(p) {
    for (const [spur,info] of spuren) if (info.p===p) entfernen(spur)
    loeschen(kacheln.get('kamera:'+p.identity))
  }
  function stumm(info) {
    const medium=spuren.get(info.track)?.medium
    if (medium?.tagName==='VIDEO') medium.hidden=info.isMuted
    beschriften()
  }
  // Die lokalen Spuren verlassen die Vorschau erst nach dem ausdrücklichen Beitritt.
  const geraete=[
    {art:'audio',titel:'Mikrofon',an:mikrofon,aus:lautlos,taste:holen('tonprobe'),wahl:holen('mikrofone')},
    {art:'video',titel:'Kamera',an:kamera,aus:ohneBild,taste:holen('bildprobe'),wahl:holen('kameras')}
  ]
  let verbindung=false
  function aktualisieren() {
    for (const g of geraete) {
      g.taste.innerHTML=(g.spur?g.an:g.aus)+g.titel+(g.wartet?' …':g.spur?' an':' aus')
      g.taste.setAttribute('aria-pressed',String(!!g.spur))
      g.taste.disabled=g.wahl.disabled=verbindung || !!g.wartet
    }
    holen('stumm').hidden=!!geraete[0].spur
    eigenbild.hidden=!geraete[1].spur
    beitreten.disabled=verbindung || Date.now()<beginn
    const aktiv=geraete.filter(g=>g.spur).map(g=>g.titel)
    holen('freigabe').textContent=aktiv.length?'Du trittst mit '+aktiv.join(' und ')+' bei.':''
  }
  function probeStoppen(g) {
    if (!g.spur) return
    const spur=g.spur
    g.spur=null
    if (g.art==='video') spur.detach(eigenbild)
    spur.stop()
  }
  async function auswahl(g) {
    const spur=g.spur
    const liste=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind===g.art+'input' && d.deviceId)
    if (!spur || spur!==g.spur || ende) return
    g.wahl.replaceChildren(...liste.map((d,i)=>new Option(d.label||g.titel+' '+(i+1),d.deviceId)))
    g.wahl.value=spur.mediaStreamTrack.getSettings().deviceId??''
    g.wahl.parentElement.hidden=liste.length<2
  }
  async function probe(g,wechsel=false) {
    if (g.wartet || verbindung || ende) return
    hinweis.textContent=''
    if (wechsel && !g.spur) return
    if (g.spur && !wechsel) {
      probeStoppen(g)
      return aktualisieren()
    }
    const anfrage=Symbol()
    g.wartet=anfrage
    aktualisieren()
    try {
      const optionen=g.wahl.value?{deviceId:{exact:g.wahl.value}}:true
      const [spur]=await window.LivekitClient.createLocalTracks({
        video:g.art==='video' && optionen,audio:g.art==='audio' && optionen
      })
      if (ende || g.wartet!==anfrage) return spur.stop()
      probeStoppen(g)
      g.spur=spur
      spur.mediaStreamTrack.addEventListener('ended',()=>{
        if (g.spur!==spur) return
        probeStoppen(g)
        g.wahl.replaceChildren()
        g.wahl.parentElement.hidden=true
        hinweis.textContent=g.titel+' ist nicht mehr verfügbar.'
        aktualisieren()
      },{once:true})
      if (g.art==='video') spur.attach(eigenbild)
      void auswahl(g).catch(()=>{})
    } catch {
      if (g.wartet!==anfrage) return
      probeStoppen(g)
      g.wahl.replaceChildren()
      g.wahl.parentElement.hidden=true
      hinweis.textContent=g.titel+' nicht verfügbar. Prüfe das Gerät und die Berechtigung im Browser.'
    } finally {
      if (g.wartet===anfrage) {
        g.wartet=null
        aktualisieren()
      }
    }
  }
  for (const g of geraete) {
    g.taste.onclick=()=>probe(g)
    g.wahl.onchange=()=>probe(g,true)
    g.wahl.parentElement.insertAdjacentHTML('beforeend',symbol('M6 9l6 6 6-6'))
  }
  async function uebernehmen(g) {
    const spur=g.spur
    if (!spur) return
    if (g.art==='video') spur.detach(eigenbild)
    try {
      await ich.publishTrack(spur)
      if (ende) spur.stop()
      g.spur=null
    } catch {
      probeStoppen(g)
      if (!ende) melden(g.titel+' konnte nicht eingeschaltet werden.')
    }
  }
  function beschriften() {
    for (const [id,aktiv,an,aus,aktion] of [
      ['mikrofon',ich.isMicrophoneEnabled,mikrofon,lautlos,ich.isMicrophoneEnabled?'Stummschalten':'Mikrofon an'],
      ['kamera',ich.isCameraEnabled,kamera,ohneBild,ich.isCameraEnabled?'Kamera aus':'Kamera an'],
      ['teilen',ich.isScreenShareEnabled,teilen,teilen,ich.isScreenShareEnabled?'Freigabe beenden':'Bildschirm teilen']
    ]) {
      const taste=holen(id)
      taste.setAttribute('aria-pressed',String(!!aktiv))
      taste.innerHTML=aktiv?an:aus
      taste.title=aktion
      taste.setAttribute('aria-label',aktion)
    }
    for (const p of [ich,...raum.remoteParticipants.values()]) {
      const ton=kacheln.get('kamera:'+p.identity)?.querySelector('.stumm')
      if (ton) ton.hidden=!!p.isMicrophoneEnabled
    }
  }
  let ende=false
  function beenden(meldung) {
    if (ende) return
    ende=true
    for (const g of geraete) probeStoppen(g)
    raum.disconnect()
    for (const spur of spuren.keys()) entfernen(spur)
    runde.replaceChildren()
    kacheln.clear()
    fokus=ersatz=null
    holen('seiten').hidden=true
    holen('werkzeuge').hidden=holen('ton').hidden=beitreten.hidden=true
    einstieg.hidden=holen('raumtitel').hidden=holen('status').hidden=holen('zurueck').hidden=true
    document.body.classList.remove('gespraech')
    holen('grund').textContent=meldung
    holen('abschluss').hidden=false
    holen('abschluss').querySelector('h1').focus()
  }
  raum.on(RoomEvent.ParticipantConnected,person)
    .on(RoomEvent.ParticipantDisconnected,weg)
    .on(RoomEvent.ActiveSpeakersChanged,aktive=>{
      const sprecher=new Set(aktive.map(p=>'kamera:'+p.identity))
      for (const [id,k] of kacheln) k.classList.toggle('spricht',sprecher.has(id))
    })
    .on(RoomEvent.TrackPublished,beschriften)
    .on(RoomEvent.TrackUnpublished,beschriften)
    .on(RoomEvent.TrackMuted,stumm)
    .on(RoomEvent.TrackUnmuted,stumm)
    .on(RoomEvent.TrackSubscribed,(spur,info,p)=>zeigen(spur,p))
    .on(RoomEvent.TrackUnsubscribed,entfernen)
    .on(RoomEvent.LocalTrackPublished,info=>{zeigen(info.track,ich);beschriften()})
    .on(RoomEvent.LocalTrackUnpublished,info=>{entfernen(info.track);beschriften()})
    .on(RoomEvent.AudioPlaybackStatusChanged,()=>{holen('ton').hidden=raum.canPlaybackAudio})
    .on(RoomEvent.Reconnecting,()=>melden('Die Verbindung wird wiederhergestellt …'))
    .on(RoomEvent.Reconnected,()=>melden('Wieder verbunden'))
    .on(RoomEvent.Disconnected,()=>{
      if (einstieg.hidden) beenden('Verbindung beendet. Über den Termin kannst du erneut beitreten.')
    })
  holen('ton').onclick=()=>raum.startAudio()
  holen('verlassen').onclick=()=>beenden(termin.titel)
  addEventListener('pagehide',()=>beenden(termin.titel))
  for (const [id,umschalten] of [
    ['mikrofon',()=>ich.setMicrophoneEnabled(!ich.isMicrophoneEnabled)],
    ['kamera',()=>ich.setCameraEnabled(!ich.isCameraEnabled)],
    ['teilen',()=>ich.setScreenShareEnabled(!ich.isScreenShareEnabled)]
  ]) {
    const taste=holen(id)
    taste.onclick=async()=>{
      taste.disabled=true
      try { await umschalten(); beschriften(); melden('Verbunden') }
      catch { melden('Freigabe abgebrochen oder nicht möglich. Prüfe die Berechtigungen im Browser.') }
      finally { taste.disabled=false }
    }
  }
  const beginn=termin.zeit-15*60000
  const schluss=termin.zeit+(termin.dauer+15)*60000
  let frist
  function bereit() {
    if (ende || verbindung) return
    clearTimeout(frist)
    aktualisieren()
    if (Date.now()>=schluss) return beenden('Der Termin ist vorbei.')
    if (Date.now()<beginn) {
      holen('einlass').textContent='Einlass ab '+new Date(beginn).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'})+' Uhr'
      frist=setTimeout(bereit,Math.min(60000,beginn-Date.now()))
      return
    }
    holen('einlass').textContent=''
    frist=setTimeout(bereit,Math.min(60000,schluss-Date.now()))
  }
  beitreten.onclick=async()=>{
    if (verbindung || ende || beitreten.disabled) return
    verbindung=true
    // Später erteilte Browserfreigaben dürfen beim Beitritt nichts mehr einschalten.
    for (const g of geraete) g.wartet=null
    aktualisieren()
    holen('einlass').textContent='Verbindung wird aufgebaut …'
    try {
      const r=await fetch(pfad+'/einlass',{method:'POST',headers})
      if (!r.ok) throw new Error()
      const {url,token}=await r.json()
      if (ende) return
      await raum.connect(url,token)
      if (ende) return raum.disconnect()
      einstieg.hidden=true
      document.body.classList.add('gespraech')
      holen('raumtitel').hidden=false
      person(ich)
      raum.remoteParticipants.forEach(person)
      beitreten.hidden=true
      holen('werkzeuge').hidden=false
      for (const g of geraete) holen(g.art==='video'?'kamera':'mikrofon').disabled=!!g.spur
      beschriften()
      anordnen()
      holen('teilen').hidden=!navigator.mediaDevices?.getDisplayMedia
      melden('Verbunden · '+(url.startsWith('ws:')?'Lokaler Test':'LiveKit Cloud'))
      await Promise.all(geraete.map(uebernehmen))
      if (ende) return
      holen('mikrofon').disabled=holen('kamera').disabled=false
      if (document.activeElement===document.body) holen('mikrofon').focus()
      beschriften()
      async function gueltig() {
        if (ende) return
        try {
          const t=await laden()
          if (t.folge!==termin.folge || t.abgesagt || Date.now()>=schluss) return beenden('Der Termin wurde geändert oder ist beendet.')
        } catch { return beenden('Der Zugang lässt sich nicht mehr bestätigen.') }
        setTimeout(gueltig,15000)
      }
      gueltig()
    } catch {
      if (ende) return
      if (einstieg.hidden) return beenden('Die Verbindung wurde unterbrochen.')
      verbindung=false
      bereit()
      holen('einlass').textContent='Verbindung fehlgeschlagen. Prüfe den Termin und versuche es erneut.'
    }
  }
  melden('')
  einstieg.hidden=false
  bereit()
})()
