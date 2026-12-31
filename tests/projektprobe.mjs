// Zwei fiktive Konten, nur auf diesem Rechner. Beim Beenden entfallen alle Daten.
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
import {lokalerDienst} from '../apps/api/dienst.mjs'
import {registrierung} from './profil.mjs'
import {projektprobe} from './projektbeispiel.mjs'

export async function lokal() {
  const dienst=lokalerDienst(':memory:',process.env.MITTE_WEBSITE)
  dienst.listen(0,'127.0.0.1')
  await once(dienst,'listening')
  const ort='http://127.0.0.1:'+dienst.address().port
  const ende=()=>new Promise(ok=>dienst.close(ok))
  const profile=[]
  try {
    for (const [name,mail] of [['Alex Winter','alex@example.org'],['Kim Berger','kim@example.org']]) {
      const r=await fetch(ort+'/registrieren',{method:'POST',headers:{origin:ort},redirect:'manual',
        body:registrierung({name,mail,passwort:'Mitte-Roadmap-2026!'})})
      if (r.status!==303) throw Error('Testkonto konnte nicht angelegt werden.')
      const cookie=r.headers.get('set-cookie').split(';')[0]
      const {id}=await (await fetch(ort+'/api/sitzung',{headers:{cookie}})).json()
      profile.push({id,cookie})
    }
    const {id,cookie}=profile[0]
    const headers={cookie,Origin:ort,'Content-Type':'application/json','X-Mitte-Profil':String(id)}
    const url=ort+'/api/stand'
    const {mitglieder,version}=await (await fetch(url,{headers})).json()
    const daten={fassung:1,konten:mitglieder,projekte:[{id:'plattform',titel:'MITTE OS',phase:4,
      ziel:'',person:'',team:''}],aufgaben:[{id:'profilbild',nummer:16,projekt:'plattform',
      titel:'Profilbild im geöffneten Kontomenü',inhalt:'Bild und Name im Kontomenü anzeigen.',
      prioritaet:'normal',person:'Alex Winter',erstelltVon:'Alex Winter',status:'offen',fertig:false,kommentare:[]}],
      fragen:[],nachrichten:[],teams:[],dokumente:[],feedback:[]}
    projektprobe(daten)
    const r=await fetch(url,{method:'PUT',headers,body:JSON.stringify({daten,version,bilder:[]})})
    if (!r.ok) throw Error('Projektprobe konnte nicht angelegt werden: '+r.status)
    return {ort,profile,ende,ziel:'projekt/plattform/fragen'}
  } catch(e) {await ende();throw e}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const w=await lokal()
  console.log('Projektprobe: '+w.ort+'/os/'+w.ziel)
  console.log('Testkonten: alex@example.org und kim@example.org. Testpasswort wie in der Roadmap-Vorschau.')
  process.once('SIGINT',w.ende)
  process.once('SIGTERM',w.ende)
}
