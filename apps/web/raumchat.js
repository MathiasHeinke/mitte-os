// Nur die aktuelle Verbindung erhält den Verlauf. Absender liefert LiveKit, nie der Nachrichtentext.
export function raumchat(raum,profile) {
  const holen=id=>document.getElementById(id)
  const verlauf=holen('verlauf'),eingabe=holen('nachricht'),senden=holen('senden')
  const fehler=holen('chatfehler'),zaehler=holen('ungelesen')
  const thema='lk.chat'
  const uhr=new Intl.DateTimeFormat('de-DE',{timeStyle:'short'})
  let anzahl=0,beendet=false,pause=false
  function gelesen() {
    anzahl=0
    zaehler.hidden=true
    zaehler.textContent=''
    holen('chat').setAttribute('aria-label','Chat')
  }
  function nachricht(text) {
    const p=document.createElement('p')
    // Ausschließlich sichtbare Webadressen verlinken. Der übrige Inhalt bleibt reiner Text.
    for (const teil of text.split(/(https?:\/\/[^\s<>"']+)/i)) {
      if (!/^https?:\/\//i.test(teil) || !URL.canParse(teil)) {
        p.append(teil)
        continue
      }
      const link=document.createElement('a')
      link.href=link.textContent=teil
      link.target='_blank'
      link.rel='noopener noreferrer'
      p.append(link)
    }
    return p
  }
  function anzeigen(name,text,eigen=false) {
    if (beendet || !text) return
    const unten=verlauf.scrollHeight-verlauf.scrollTop-verlauf.clientHeight<32
    const zeile=document.createElement('div')
    const autor=document.createElement('b'),zeit=document.createElement('time')
    autor.textContent=name
    zeit.textContent=uhr.format(new Date())
    zeile.append(autor,zeit,nachricht(text))
    verlauf.append(zeile)
    if (verlauf.childElementCount>500) verlauf.firstElementChild.remove()
    if (!eigen && holen('raumchat').hidden) {
      anzahl++
      zaehler.hidden=false
      zaehler.textContent=anzahl>99?'99+':String(anzahl)
      holen('chat').setAttribute('aria-label','Chat · '+anzahl+' ungelesen')
    } else if (unten || eigen) verlauf.scrollTop=verlauf.scrollHeight
  }
  raum.registerTextStreamHandler(thema,async(leser,{identity})=>{
    if (identity===raum.localParticipant.identity) return
    const profil=/^mitglied-(\d+)$/.exec(identity)
    // Nachträglich eingelassene Personen stehen nicht in der privaten Gästeliste.
    const name=profil && (profile.get(Number(profil[1]))?.name || raum.remoteParticipants.get(identity)?.name)
    if (!name) return
    let text=''
    try {
      for await (const teil of leser) {
        if (beendet || text.length+teil.length>eingabe.maxLength) return
        text+=teil
      }
      anzeigen(name,text.trim())
    } catch {
      if (!beendet) fehler.textContent='Eine Nachricht kam nicht vollständig an.'
    }
  })
  eingabe.oninput=()=>{senden.disabled=pause || eingabe.readOnly || !eingabe.value.trim()}
  eingabe.onkeydown=e=>{
    if (e.key==='Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      if (!senden.disabled) holen('schreiben').requestSubmit()
    }
  }
  holen('schreiben').onsubmit=async e=>{
    e.preventDefault()
    const text=eingabe.value.trim()
    if (beendet || !text || senden.disabled) return
    senden.disabled=eingabe.readOnly=true
    fehler.textContent=''
    eingabe.focus()
    try {
      await raum.localParticipant.sendText(text,{topic:thema})
      anzeigen('Du',text,true)
      eingabe.value=''
    } catch {
      if (!beendet) fehler.textContent='Senden fehlgeschlagen. Versuche es erneut.'
    } finally {
      eingabe.readOnly=false
      eingabe.oninput()
    }
  }
  return {
    pausieren(aktiv) {
      pause=aktiv
      eingabe.oninput()
    },
    oeffnen() {
      if (anzahl) verlauf.scrollTop=verlauf.scrollHeight
      gelesen()
      eingabe.focus()
    },
    beenden() {
      beendet=true
      raum.unregisterTextStreamHandler(thema)
      gelesen()
      verlauf.replaceChildren()
      eingabe.value=fehler.textContent=''
    }
  }
}
