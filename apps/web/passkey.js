// Dieselbe Datei dient der Anmeldeseite und „Mein Konto“. Geprüft wird ausschließlich im Dienst.
const passkeygeraet=(() => {
  const verfuegbar=!!window.PublicKeyCredential && !!navigator.credentials
  const bytes=wert=>Uint8Array.from(atob(wert.replace(/-/g,'+').replace(/_/g,'/')),z=>z.charCodeAt(0))
  const kodieren=wert=>btoa(Array.from(new Uint8Array(wert),b=>String.fromCharCode(b)).join(''))
    .replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
  const kennungen=liste=>liste?.map(p=>({...p,id:bytes(p.id)}))
  function antwort(p,felder) {
    const response={}
    for (const feld of felder) if (p.response[feld]) response[feld]=kodieren(p.response[feld])
    return {id:p.id,rawId:kodieren(p.rawId),type:p.type,clientExtensionResults:{},response}
  }
  async function einrichten(optionen) {
    const p=await navigator.credentials.create({publicKey:{...optionen,challenge:bytes(optionen.challenge),
      user:{...optionen.user,id:bytes(optionen.user.id)},excludeCredentials:kennungen(optionen.excludeCredentials)}})
    const ergebnis=antwort(p,['clientDataJSON','attestationObject'])
    ergebnis.response.transports=p.response.getTransports?.()||[]
    return ergebnis
  }
  async function verwenden(optionen) {
    const p=await navigator.credentials.get({publicKey:{...optionen,challenge:bytes(optionen.challenge),
      allowCredentials:kennungen(optionen.allowCredentials)}})
    return antwort(p,['clientDataJSON','authenticatorData','signature','userHandle'])
  }
  // Der Browser nennt Abbruch, Zeitüberschreitung und fehlende Passkeys absichtlich gleich.
  const abgebrochen=e=>e?.name==='NotAllowedError' || e?.name==='AbortError'
  return {verfuegbar,einrichten,verwenden,abgebrochen}
})()

;(() => {
  const knopf=document.querySelector('#passkey-anmelden')
  if (!knopf || !passkeygeraet.verfuegbar) return
  knopf.hidden=false
  const meldung=document.createElement('p')
  meldung.setAttribute('role','alert')
  knopf.after(meldung)
  knopf.onclick=async()=>{
    knopf.disabled=true
    meldung.textContent=''
    try {
      const r=await fetch('/api/passkeys/anmelden',{method:'PUT'})
      if (r.status===429) throw Object.assign(new Error(),{text:await r.text()})
      if (!r.ok) throw new Error()
      const passkey=await passkeygeraet.verwenden(await r.json())
      const form=document.createElement('form')
      form.method='post'
      form.action='/zweiter-faktor'
      const ziel=document.querySelector('form input[name=weiter]')?.value||''
      for (const [name,wert] of [['passkey',JSON.stringify(passkey)],['weiter',ziel]]) {
        const feld=document.createElement('input')
        feld.type='hidden'
        feld.name=name
        feld.value=wert
        form.append(feld)
      }
      document.body.append(form)
      form.submit()
    } catch (e) {
      meldung.textContent=e.text||(passkeygeraet.abgebrochen(e)?
        'Es wurde kein Passkey verwendet. Versuche es erneut oder melde dich mit Passwort und Code an.':
        'Die Anmeldung mit Passkey ist gerade nicht möglich. Melde dich mit Passwort und Code an.')
      knopf.disabled=false
    }
  }
  // Nach dem Zurücknavigieren muss der Knopf wieder bedienbar sein.
  addEventListener('pageshow',e=>{ if (e.persisted) knopf.disabled=false })
})()
