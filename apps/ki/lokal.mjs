// Das normale MITTE OS mit einem eigenen, persistenten Arbeitsbereich.
// Weder Konten noch Inhalte werden aus einer anderen Installation übernommen.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {lokalerDienst} from '../api/dienst.mjs'
import {stagingseite} from '../api/website.mjs'
import {projektprobe,beispielnamen} from './projektprobe.mjs'
import {mitTeam} from './parallel/dienst.mjs'
import {pruefe} from './modelle.mjs'

const leute=['Alex Winter','Kim Berger']
const bild=readFileSync(new URL('../web/medien/favicon.png',import.meta.url))
const vorhaben={
  id:'profilbild',nummer:16,projekt:'plattform',titel:'Profilbild im geöffneten Kontomenü',
  inhalt:'Zeige im geöffneten Menü ganz oben das vorhandene Profilbild zusammen mit dem Namen. Das Bild im Menüknopf soll bleiben. Wenn ein Foto fehlt, nutze Initialen. Lange Namen sollen auch auf dem Handy passen. Ein geändertes Foto muss ohne Neuladen erscheinen.',
  prioritaet:'normal',person:leute[0],erstelltVon:leute[0],status:'offen',fertig:false,kommentare:[]
}

async function anmelden(ort,ordner,index) {
  const datei=join(ordner,'lokal-'+index)
  if(!existsSync(datei)) writeFileSync(datei,randomBytes(36).toString('hex'),{flag:'wx',mode:0o600})
  const passwort=readFileSync(datei,'utf8')
  const mail='lokal-'+index+'@mitte.invalid'
  const post=(pfad,body)=>fetch(ort+pfad,{method:'POST',headers:{Origin:ort},redirect:'manual',body})
  let r=await post('/anmelden',new URLSearchParams({mail,passwort}))
  if(r.status===401) {
    const daten=new FormData()
    for(const [k,v] of Object.entries({name:leute[index],ort:'Lokal',mail,passwort})) daten.set(k,v)
    daten.set('foto',new Blob([bild],{type:'image/png'}),'profil.png')
    r=await post('/registrieren',daten)
  }
  pruefe(r.status===303,'Das lokale Konto konnte nicht geöffnet werden ('+r.status+').')
  const cookie=r.headers.get('set-cookie')?.split(';')[0]
  pruefe(cookie,'Lokale Sitzung fehlt.')
  const {id}=await (await fetch(ort+'/api/sitzung',{headers:{cookie},redirect:'error'})).json()
  pruefe(id>0,'Anmeldung im lokalen Arbeitsbereich fehlgeschlagen.')
  return {id,cookie}
}

export async function lokal(ordner,optionen={}) {
  mkdirSync(ordner,{recursive:true,mode:0o700})
  // Pro Verzeichnis nur ein Dienst, sonst könnten sich zwei Starts gegenseitig
  // einen laufenden Auftrag als „unterbrochen“ markieren.
  const sperre=new DatabaseSync(join(ordner,'belegt.sqlite'))
  try {sperre.exec('BEGIN EXCLUSIVE')}
  catch {sperre.close();throw new Error('Diese lokale Mitte-App läuft bereits. Bitte im Dock öffnen.')}
  const konten=new Set()
  let erweiterung
  const dienst=lokalerDienst(join(ordner,'mitte.sqlite'),stagingseite,
    optionen.projektprobe?undefined:api=>erweiterung=mitTeam(api,{...optionen,ordner,konten}))
  const ende=()=>new Promise(ok=>dienst.close(()=>{sperre.close();ok()}))
  try {
    await erweiterung?.starten()
    dienst.listen(0,'127.0.0.1')
    await once(dienst,'listening')
    const ort='http://127.0.0.1:'+dienst.address().port
    const profile=[]
    for(const i of leute.keys()) {
      const profil=await anmelden(ort,ordner,i)
      profile.push(profil)
      konten.add(profil.id)
    }
    const {id,cookie}=profile[0]
    const headers={cookie,Origin:ort,'Content-Type':'application/json','X-Mitte-Profil':String(id)}
    const url=ort+'/api/stand'
    const stand=await (await fetch(url,{headers,redirect:'error'})).json()
    if(!stand.daten || optionen.projektprobe && beispielnamen(stand.daten,leute[0])) {
      const daten=stand.daten || {fassung:1,konten:stand.mitglieder,projekte:[{id:'plattform',titel:'MITTE OS',phase:4,
        ziel:'Mitglieder können Änderungen vorschlagen, zusammen erproben und nachvollziehbar prüfen.',person:'',team:''}],
        aufgaben:[structuredClone(vorhaben)],fragen:[],nachrichten:[],teams:[],dokumente:[],feedback:[]}
      if (optionen.projektprobe && !stand.daten) projektprobe(daten)
      const r=await fetch(url,{method:'PUT',headers,body:JSON.stringify({daten,version:stand.version,bilder:[]}),redirect:'error'})
      pruefe(r.ok,'Der lokale Arbeitsbereich konnte nicht eingerichtet werden ('+r.status+').')
    }
    const ziel=!stand.daten||stand.daten.aufgaben.some(a=>a.id===vorhaben.id)?'aufgabe/'+vorhaben.id:'aufgaben'
    return {ort,profile,ende,ziel:optionen.projektprobe?'projekt/plattform/fragen':ziel}
  } catch(e) {await ende();throw e}
}
