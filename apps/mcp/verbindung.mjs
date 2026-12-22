import { fileURLToPath } from 'node:url'
import { Hinweis } from './sitzung.mjs'

const start=fileURLToPath(new URL('start.mjs',import.meta.url))
export const befehl=ursprung=>`node "${start}" anmelden ${ursprung}`
const meldungen={
  400:'MITTE OS hat die Angaben abgelehnt.',
  403:'Dafür fehlt dir die Berechtigung.',
  404:'Nicht gefunden.',
  409:'Der Stand hat sich gerade geändert. Bitte lies den Eintrag neu und versuche es erneut.',
  413:'Die Dateien sind zu groß. Möglich sind 10 MB je Datei und 20 MB insgesamt.'
}

export function verbindung(ursprung,ablage) {
  let stand=null
  let letzter=Promise.resolve()

  async function holen(pfad,{method='GET',profil,...optionen}={}) {
    const sitzung=ablage.lesen()
    if (!sitzung) throw abgemeldet()
    const lesend=method==='GET'
    let antwort
    try {
      antwort=await fetch(ursprung+pfad,{...optionen,method,redirect:'manual',signal:AbortSignal.timeout(45000),headers:{
        cookie:sitzung.keks,...!lesend && {origin:ursprung},...profil && {'X-Mitte-Profil':String(profil.id)},...optionen.headers
      }})
    } catch {
      throw new Hinweis(lesend?ursprung+' ist nicht erreichbar.':
        'Die Verbindung ist abgebrochen. Vielleicht wurde die Änderung trotzdem gespeichert. Bitte sieh nach, bevor du sie wiederholst.')
    }
    if (antwort.status===401 || antwort.headers.get('location')?.startsWith('/anmelden')) throw abgemeldet()
    if (antwort.status<400) return antwort
    const text=antwort.headers.get('content-type')?.startsWith('text/plain')?(await antwort.text()).trim():''
    throw Object.assign(new Hinweis(text.slice(0,300) || meldungen[antwort.status] || 'MITTE OS ist vorübergehend nicht erreichbar (Status '+antwort.status+').'),{status:antwort.status})
  }
  function abgemeldet() {
    stand=null
    return new Hinweis(`Du bist bei ${ursprung} nicht angemeldet. Bitte die Person, diesen Befehl selbst in einem Terminal auszuführen: ${befehl(ursprung)}\nFrage nicht nach Passwort oder Code. Danach geht es ohne Neustart weiter.`)
  }

  async function lesen(frisch=false) {
    const keks=ablage.lesen()?.keks
    if (frisch || stand?.keks!==keks) stand=null
    const antwort=await holen('/api/stand'+(stand?'?seit='+encodeURIComponent(stand.version):''))
    if (antwort.status!==204) stand={keks,...await antwort.json()}
    if (!stand.daten) throw new Hinweis('Der Arbeitsbereich ist noch leer. Öffne MITTE OS bitte einmal im Browser: '+ursprung+'/os/')
    const {daten,profil,version,fassungen}=structuredClone(stand)
    daten.feedback??=[]
    return {daten,profil,version,fassungen,ich:profil.name}
  }

  // Beide Dienste speichern unter derselben Adresse, aber verschieden: Staging einzelne Einträge,
  // der lokale Prototyp den ganzen Stand. Werkzeuge nennen deshalb nur ihre geänderten Einträge.
  async function versuchen(aendern,bilder) {
    const alles=await lesen()
    const {daten,profil,version,fassungen}=alles
    const {eintraege,ergebnis}=aendern(alles)
    for (const [bereich,wert] of eintraege) if (!daten[bereich].includes(wert)) daten[bereich].push(wert)
    const paket=profil.staging?{bilder,aenderungen:eintraege.map(([bereich,wert])=>({bereich,fassung:fassungen[bereich+'/'+wert.id]||0,wert}))}:
      {version,daten,bilder}
    try {
      const antwort=eintraege.length?await (await holen('/api/stand',{method:'PUT',profil,body:JSON.stringify(paket),
        headers:{'Content-Type':'application/json'}})).json():{}
      return {...alles,ergebnis,nummern:antwort.nummern||{}}
    } finally { stand=null }
  }
  function schreiben(aendern,bilder=[]) {
    const auftrag=letzter.then(async()=>{
      for (let versuch=1;;versuch++) {
        try { return await versuchen(aendern,bilder) }
        // Fremde Änderungen gewinnen: Die eigene Änderung wird am neuen Stand erneut geprüft.
        catch (fehler) { if (fehler.status!==409 || versuch===4) throw fehler }
      }
    })
    letzter=auftrag.catch(()=>{})
    return auftrag
  }
  return {ursprung,holen,lesen,schreiben,vergessen:()=>{ stand=null }}
}
