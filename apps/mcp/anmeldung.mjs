import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { Hinweis, laufzeit } from './sitzung.mjs'

// Passwort und Code gehen vom Terminal direkt an MITTE OS. Agenten sehen beides nicht.
export function terminal() {
  if (!process.stdin.isTTY) throw new Hinweis('Bitte führe die Anmeldung selbst in einem Terminal aus. Passwort und Code gehören nicht in den Chat.')
  return async(frage,geheim=false)=>{
    let still=false
    const ausgabe=new Writable({write(teil,_,fertig) {
      if (!still) process.stdout.write(teil)
      fertig()
    }})
    const eingabe=createInterface({input:process.stdin,output:ausgabe,terminal:true})
    eingabe.on('SIGINT',()=>{
      process.stdout.write('\n')
      process.exit(130)
    })
    const antwort=eingabe.question(frage)
    still=geheim
    const wert=await antwort
    eingabe.close()
    if (geheim) process.stdout.write('\n')
    return wert
  }
}

function kekse(antwort) {
  return antwort.headers.getSetCookie().map(z=>z.split(';')[0]).filter(z=>!z.endsWith('='))
}
const meldung=html=>/role="alert"[^>]*>([^<]+)</.exec(html)?.[1].trim()

export async function anmelden(ursprung,ablage,fragen,sagen=()=>{}) {
  const holen=(pfad,felder,keks='')=>fetch(ursprung+pfad,{
    method:felder?'POST':'GET',redirect:'manual',signal:AbortSignal.timeout(30000),
    headers:{origin:ursprung,...keks && {cookie:keks}},body:felder && new URLSearchParams(felder)
  }).catch(()=>{ throw new Hinweis(ursprung+' ist nicht erreichbar.') })
  const sichern=keks=>ablage.schreiben({keks,bis:Date.now()+laufzeit})

  const mail=(await fragen('E-Mail: ')).trim()
  const passwort=await fragen('Passwort (Eingabe bleibt unsichtbar): ',true)
  const erste=await holen('/anmelden',{mail,passwort,weiter:'/os/'})
  if (erste.status!==303) throw new Hinweis(meldung(await erste.text()) || 'Die Anmeldung ist fehlgeschlagen (Status '+erste.status+').')
  // Der lokale Prototyp kennt keinen zweiten Faktor.
  const lokal=kekse(erste).find(k=>k.startsWith('mitte_os_'))
  if (lokal) return sichern(lokal)
  const vorstufe=kekse(erste).find(k=>/^(__Host-)?mitte-anmeldung=/.test(k))
  if (!vorstufe) throw new Hinweis('MITTE OS hat unerwartet geantwortet. Bitte versuche es später erneut.')
  if ((await (await holen('/zweiter-faktor',null,vorstufe)).text()).includes('class="einrichtung"')) {
    throw new Hinweis('Richte den zweiten Faktor bitte zuerst im Browser ein: '+ursprung+'/anmelden')
  }
  while (true) {
    const code=(await fragen('Code aus deiner Authenticator-App: ')).replace(/\s/g,'')
    const zweite=await holen('/zweiter-faktor',{code},vorstufe)
    const sitzung=kekse(zweite).find(k=>/^(__Host-)?mitte-sitzung=/.test(k))
    if (zweite.status===303 && sitzung) return sichern(sitzung)
    const html=await zweite.text()
    if (!html.includes('einmalcode')) throw new Hinweis(meldung(html) || 'Die Anmeldung ist abgelaufen. Bitte beginne erneut.')
    sagen(meldung(html) || 'Der Code stimmt nicht.')
  }
}

export async function abmelden(ursprung,ablage) {
  const sitzung=ablage.lesen()
  ablage.loeschen()
  if (!sitzung) return false
  const antwort=await fetch(ursprung+'/abmelden',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(30000),
    headers:{origin:ursprung,cookie:sitzung.keks},body:new URLSearchParams()}).catch(()=>null)
  if (!antwort || antwort.status>=400) throw new Hinweis('Die Sitzung ist auf diesem Gerät gelöscht, konnte aber bei MITTE OS nicht beendet werden. Dort läuft sie 31 Tage nach der letzten Nutzung ab. Im Browser kannst du sie unter „Mein Konto“ sofort beenden.')
  return true
}
