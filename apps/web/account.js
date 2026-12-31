// Auch nach dem Zurücknavigieren soll der Kopf zum angemeldeten Konto passen.
(() => {
  const passwort=document.querySelector('#passwort')
  const schalter=document.querySelector('button[aria-controls="passwort"]')
  if (passwort && schalter) {
    schalter.hidden=false
    schalter.onclick=()=>{
      const sichtbar=passwort.type==='password'
      passwort.type=sichtbar?'text':'password'
      schalter.textContent=sichtbar?'Verbergen':'Anzeigen'
      schalter.setAttribute('aria-label','Passwort '+schalter.textContent.toLowerCase())
    }
  }
  // Alte Direktlinks können auch auf der öffentlichen Seite oder nach der Anmeldung ankommen.
  if (/^#(?:aufgaben?|projekte?|fragen?|entscheidungen|entscheidung|beschluss|teams|mitglieder|nachrichten|wissen|konto|suche|info|abgeschlossen|entwurf)(?:[/?]|$)/.test(location.hash)) {
    const ziel='/os/'+location.hash.slice(1)
    if (location.pathname==='/') return location.replace(ziel)
    if (location.pathname==='/anmelden') return location.replace('/anmelden?weiter='+encodeURIComponent(ziel))
  }
  async function abgleichen() {
    if (document.hidden) return
    try {
      const antwort=await fetch('/api/sitzung')
      if (antwort.ok && String((await antwort.json()).id)!==document.body.dataset.konto) {
        // Beim Kontowechsel auf der aktuellen Website-Unterseite bleiben.
        if (document.body.classList.contains('zugang')) location.replace('/')
        else location.reload()
      }
    } catch {}
  }
  addEventListener('pageshow',e=>{ if (e.persisted) abgleichen() })
  document.addEventListener('visibilitychange',abgleichen)
})()
