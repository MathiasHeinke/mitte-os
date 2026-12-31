import {beispiele,beispieltermine} from './vorschaudaten.mjs'
// Lokale Vorschau mit erfundenen Daten. Beim Beenden verschwindet der gesamte Stand.
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { once } from 'node:events'
import { lokalerDienst } from '../apps/api/dienst.mjs'
import { arbeitsbereich } from './arbeitsbereich.mjs'
import { registrierung } from './profil.mjs'

const port=Number(process.argv[2]||4314)
const dienst=lokalerDienst(':memory:',process.env.MITTE_WEBSITE)
dienst.listen(port,'127.0.0.1')
await once(dienst,'listening')
const ort='http://127.0.0.1:'+dienst.address().port
const {daten}=arbeitsbereich()
const name='Kim Beispiel'
async function testkonto(name,mail,farbe='#16734a') {
  // Unterschiedliche Testbilder, ohne Fotos echter Mitglieder zu verwenden.
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="'+farbe+'"/><text x="50" y="69" text-anchor="middle" fill="white" font-size="54" font-family="sans-serif">'+name[0]+'</text></svg>'
  const foto=new Blob([await sharp(Buffer.from(svg)).png().toBuffer()],{type:'image/png'})
  const antwort=await fetch(ort+'/registrieren',{method:'POST',headers:{origin:ort},redirect:'manual',
    body:registrierung({name,mail,foto,passwort:'Mitte-Roadmap-2026!'})})
  if (antwort.status!==303) throw new Error('Das Testkonto konnte nicht angelegt werden.')
  return antwort
}
const antwort=await testkonto(name,'kim@example.org')
const cookie=antwort.headers.get('set-cookie').split(';')[0]
const {mitglieder}=await (await fetch(ort+'/api/stand',{headers:{cookie}})).json()
Object.assign(daten.konten.find(k=>k.konto===1),mitglieder[0])
const termine=process.argv.includes('--termine')
const umfrage=termine || process.argv.includes('--umfragen')
const frageId='04abcde0-1234-41bc-beef-001122334456'
beispiele(daten,frageId,umfrage,termine)
const r=await fetch(ort+'/api/stand',{method:'PUT',headers:{origin:ort,cookie,'X-Mitte-Profil':'1','Content-Type':'application/json'},
  body:JSON.stringify({daten,version:0,bilder:[]})})
if (!r.ok) throw new Error('Beispieldaten konnten nicht gespeichert werden ('+r.status+').')
const max=await testkonto('Max Beispiel','max@example.org','#7552b7')
if (umfrage) {
  const lea=await testkonto('Lea Beispiel','lea@example.org','#b84c29')
  const jonas=await testkonto('Jonas Beispiel','jonas@example.org','#2d658d')
  for (const [konto,person,auswahl] of [[2,max,[0,1]],[3,lea,[0,2]],[4,jonas,[0]]]) {
    const stimme=await fetch(ort+'/api/umfragen/'+frageId,{method:'PUT',
      headers:{origin:ort,cookie:person.headers.get('set-cookie').split(';')[0],'X-Mitte-Profil':String(konto),'Content-Type':'application/json'},
      body:JSON.stringify({vorher:[],auswahl})})
    if (!stimme.ok) throw new Error('Die Beispielstimme konnte nicht gespeichert werden ('+stimme.status+').')
  }
}
if (termine) {
  const anlegen=async(pfad,konto,befehl)=>{
    const profil=konto===1?antwort:max
    const r=await fetch(ort+'/api/termine'+pfad,{method:pfad?'PUT':'POST',
      headers:{origin:ort,cookie:profil.headers.get('set-cookie').split(';')[0],'X-Mitte-Profil':String(konto),'Content-Type':'application/json'},
      body:JSON.stringify(befehl)})
    if (!r.ok) throw new Error('Testtermin nicht angelegt ('+r.status+').')
    return r.json()
  }
  for (const id of await beispieltermine(anlegen,frageId,{art:'livekit'})) console.log(ort+'/os/termine/'+id)
}
console.log(ort+'/os/'+(umfrage?'frage/'+frageId:'aufgaben/roadmap'))
