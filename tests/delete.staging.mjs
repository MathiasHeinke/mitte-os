import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {randomUUID} from 'node:crypto'
import {pruefumgebung} from './pruefumgebung.mjs'
import {beiAnmeldung,fassung} from '../apps/staging/teilnahme.mjs'
import {geloeschteZiele,postausgang} from '../apps/staging/postausgang.mjs'
import {bildLesen,laden,speichern,umfrageErgebnis} from '../apps/staging/daten.mjs'
import loeschungen from '../apps/web/geloescht.js'

async function umgebung(t) {
  const {pool}=await pruefumgebung(t)
  const dateien=new Map(),post=[]
  const speicher={async pruefen(){return 'NO_THREATS_FOUND'},async schreiben(b){dateien.set(b.pfad,b.puffer)},
    async lesen(pfad){return dateien.get(pfad)},async entfernen(pfad){dateien.delete(pfad)}}
  const versand={erlaubt:()=>true,async senden(mail,titel,text){post.push({mail,titel,text})}}
  async function anmelden(name,verwaltung=false) {
    const mail=name.toLowerCase()+'@example.org',kennung=randomUUID()
    const {rows:[{id}]}=await pool.query('INSERT INTO mitte.konto(mail,name,uid,verwaltung,teilnahme) VALUES ($1,$2,$3,$4,$5) RETURNING id',[mail,name,randomUUID(),verwaltung,beiAnmeldung({meinungen:fassung})])
    await pool.query("INSERT INTO mitte.sitzung(kennung,konto,bis) VALUES($1,$2,now()+interval '1 hour')",[kennung,id])
    return {id,name,mail,kennung,generation:0,verwaltung}
  }
  const setzen=(profil,bereich,wert,fassung=0,bilder=[])=>
    speichern(pool,profil,{aenderungen:[{bereich,fassung,wert:structuredClone(wert)}],bilder},speicher,versand)
  const lesen=async(profil,bereich)=>(await laden(pool,profil,null,versand)).daten[bereich][0]
  const ausgang=postausgang(pool,versand,'https://example.org',speicher)
  return {pool,speicher,post,setzen,lesen,ausgang:async()=>{ausgang();await ausgang.warten()},
    kim:await anmelden('Kim',true),lea:await anmelden('Lea'),nora:await anmelden('Nora')}
}
const aufgabe=person=>({id:randomUUID(),titel:'Treffen',nummer:1,inhalt:'',erstelltVon:person,kommentare:[],
  status:'offen',fertig:false,person:'',prioritaet:'normal',projekt:''})

test('Mit dem Kommentar entfallen Text, Umfrage und Anhang. Die übrigen Kommentare behalten ihre Nummer',async t=>{
  const {pool,speicher,setzen,lesen,kim,lea,nora}=await umgebung(t)
  const a=aufgabe(lea.name)
  await setzen(lea,'aufgaben',a)
  const umfrage={titel:'Wann?',optionen:['Heute','Morgen'],mehrfach:false,ohneNamen:false,frist:null}
  const id='0123456789abcdef',zeit=Date.now()
  const inhalt=(await sharp({create:{width:4,height:4,channels:3,background:'red'}}).png().toBuffer()).toString('base64')
  a.kommentare=[{person:lea.name,zeit,inhalt:'Privates Foto ![Foto](bild:'+id+')',umfrage},{person:lea.name,zeit,inhalt:'Bleibt',umfrage}]
  const schreiben=speicher.schreiben
  let hochgeladen=false
  speicher.schreiben=async b=>{hochgeladen=true;await schreiben(b)}
  await pool.query('UPDATE mitte.konto SET teilnahme=NULL WHERE id=$1',[lea.id])
  await assert.rejects(setzen(lea,'aufgaben',a,1,[{id,format:'image/png',inhalt}]),{status:412})
  assert.equal(hochgeladen,false)
  await pool.query('UPDATE mitte.konto SET teilnahme=$2 WHERE id=$1',[lea.id,beiAnmeldung({meinungen:fassung})])
  await setzen(lea,'aufgaben',a,1,[{id,format:'image/png',inhalt}])
  assert.ok(hochgeladen)
  for (const nr of [1,2]) await umfrageErgebnis(pool,nora,a.id,{vorher:[],auswahl:[nr-1]},'aufgaben',nr)
  assert.equal((await bildLesen(pool,nora,id,speicher)).format,'image/png')

  const alt=await lesen(lea,'aufgaben')
  const neu={...alt,kommentare:[loeschungen.leeren(alt.kommentare[0]),alt.kommentare[1]]}
  await assert.rejects(setzen(nora,'aufgaben',neu,2),{status:403})
  await setzen(kim,'aufgaben',neu,2)
  assert.deepEqual(await lesen(nora,'aufgaben'),neu)
  const {rows:[zeile]}=await pool.query('SELECT to_jsonb(e)::text AS alles,umfrage FROM mitte.eintrag e WHERE id=$1',[a.id])
  assert.doesNotMatch(zeile.alles,/Privates Foto|0123456789abcdef/)
  assert.deepEqual(Object.keys(zeile.umfrage.antworten),['2'])
  assert.deepEqual(Object.keys(zeile.umfrage.antwortstimmen),['2'])
  await assert.rejects(umfrageErgebnis(pool,nora,a.id,undefined,'aufgaben',1),{status:404})
  assert.equal((await umfrageErgebnis(pool,nora,a.id,undefined,'aufgaben',2)).ergebnis[1].anzahl,1)
  await assert.rejects(bildLesen(pool,lea,id,speicher),{status:404})
  assert.deepEqual((await pool.query('SELECT konto,aktion,ziel FROM mitte.protokoll')).rows,
    [{konto:kim.id,aktion:'Kommentar gelöscht',ziel:'aufgaben/'+a.id+'?kommentar=1'}])

  // Die letzte eigene Umfrage hinterlässt keine leere Hülle. Eigene Löschungen stehen nicht im Protokoll.
  await setzen(lea,'aufgaben',{...neu,kommentare:[neu.kommentare[0],loeschungen.leeren(neu.kommentare[1])]},3)
  assert.equal((await pool.query('SELECT umfrage FROM mitte.eintrag WHERE id=$1',[a.id])).rows[0].umfrage,null)
  assert.equal((await pool.query('SELECT 1 FROM mitte.protokoll')).rowCount,1)
})

test('Ein in einer anderen Diskussion verwendetes Bild bleibt nach dem Löschen sichtbar',async t=>{
  const {pool,speicher,setzen,lea,nora}=await umgebung(t)
  const a=aufgabe(lea.name),id='fedcba9876543210',bild='![Foto](bild:'+id+')'
  const inhalt=(await sharp({create:{width:4,height:4,channels:3,background:'blue'}}).png().toBuffer()).toString('base64')
  await setzen(lea,'aufgaben',a)
  a.kommentare=[{person:lea.name,zeit:Date.now(),inhalt:bild}]
  await setzen(lea,'aufgaben',a,1,[{id,format:'image/png',inhalt}])
  await setzen(nora,'aufgaben',{...aufgabe(nora.name),inhalt:bild})
  a.kommentare=[loeschungen.leeren(a.kommentare[0])]
  await setzen(lea,'aufgaben',a,2)
  assert.equal((await bildLesen(pool,nora,id,speicher)).format,'image/png')
})

test('Noch nicht versandte E-Mails zitieren keinen gelöschten Kommentar',async t=>{
  const {pool,post,ausgang,setzen,kim,lea}=await umgebung(t)
  const a=aufgabe(lea.name)
  await setzen(lea,'aufgaben',a)
  const kommentar=inhalt=>({person:kim.name,zeit:Date.now(),inhalt})
  a.kommentare=[kommentar('Versehentlich geschrieben'),kommentar('Bleibt stehen')]
  await setzen(kim,'aufgaben',a,1)
  a.kommentare[0]=loeschungen.leeren(a.kommentare[0])
  await setzen(kim,'aufgaben',a,2)
  await ausgang()
  assert.equal(post.length,0)
  await pool.query("UPDATE mitte.hinweis SET ab=now() WHERE status='offen'")
  await ausgang()
  assert.equal(post.length,1)
  assert.match(post[0].text,/Bleibt stehen/)
  assert.doesNotMatch(post[0].text,/Versehentlich/)
})

for (const alle of [false,true]) test(alle?'Vollständig gelöschte Sammlung entfällt':'Nur der verbliebene Kommentar bestimmt Auszug und Link',async t=>{
  const {pool,post,ausgang,setzen,kim,lea}=await umgebung(t)
  const a=aufgabe(lea.name)
  await setzen(lea,'aufgaben',a)
  for (const inhalt of ['Sofort','Zweiter Beitrag','Dritter Beitrag']) {
    a.kommentare.push({person:kim.name,zeit:Date.now(),inhalt})
    await setzen(kim,'aufgaben',a,a.kommentare.length)
    await ausgang()
  }
  assert.equal(post.length,1)
  a.kommentare[2]=loeschungen.leeren(a.kommentare[2])
  if (alle) a.kommentare[1]=loeschungen.leeren(a.kommentare[1])
  await setzen(kim,'aufgaben',a,4)
  await pool.query("UPDATE mitte.hinweis SET ab=now() WHERE status='offen'")
  await ausgang()
  assert.equal(post.length,alle?1:2)
  if (!alle) {
    assert.match(post[1].text,/Zweiter Beitrag/)
    assert.match(post[1].text,/\?kommentar=2/)
    assert.doesNotMatch(post[1].text,/Dritter Beitrag|gelöscht|kommentar=3/)
  }
})

test('Gelöscht bleibt gelöscht, auch wenn die bisherige Version den Eintrag danach speichert',async t=>{
  const {pool,setzen,lesen,lea,nora}=await umgebung(t)
  const beitrag={person:lea.name,zeit:Date.now(),inhalt:'Weg damit',anzahl:0,zustimmung:[]}
  const f={id:randomUUID(),titel:'Hallo',person:lea.name,zeit:Date.now(),grund:'',projekt:'',entwurf:'',verlauf:[],beitraege:[]}
  await setzen(lea,'fragen',f)
  f.beitraege=[beitrag]
  await setzen(lea,'fragen',f,1)
  await setzen(nora,'fragen',{...f,beitraege:[{...beitrag,ablehnung:[nora.name]}]},2)
  const leer=loeschungen.leeren(beitrag)
  await setzen(lea,'fragen',{...f,beitraege:[leer]},3)
  const {rows:[e]}=await pool.query('SELECT inhalt,zusatz,gegenstimmen,geloescht FROM mitte.eintrag WHERE id=$1',[f.id])
  const {geloescht:_,...bekannt}=leer
  assert.deepEqual(e,{inhalt:{...f,zeit:e.inhalt.zeit,beitraege:[{...bekannt,zeit:e.inhalt.beitraege[0].zeit}]},zusatz:null,gegenstimmen:null,geloescht:[1]})
  // Die bisherige Version ersetzt Inhalt und Zusatz vollständig aus den ihr bekannten Feldern.
  e.inhalt.beitraege.push({...beitrag,person:nora.name,inhalt:'Antwort aus der alten App'})
  await pool.query('UPDATE mitte.eintrag SET inhalt=$2,zusatz=NULL,fassung=fassung+1 WHERE id=$1',[f.id,e.inhalt])
  const {beitraege}=await lesen(lea,'fragen')
  assert.deepEqual(beitraege.map(b=>!!b.geloescht),[true,false])
  // Auch eine Korrektur des Hinweises in der bisherigen Version macht die Löschung nicht rückgängig.
  Object.assign(e.inhalt.beitraege[0],{inhalt:'Doch wieder da',zustimmung:[nora.name]})
  await pool.query('UPDATE mitte.eintrag SET inhalt=$2,zusatz=$3,fassung=fassung+1 WHERE id=$1',[f.id,e.inhalt,{bearbeitet:[0]}])
  assert.deepEqual((await lesen(nora,'fragen')).beitraege,beitraege)
})

test('Ein Kommentar mit dem Wortlaut des Hinweises gilt nicht als gelöscht',async t=>{
  const {pool,setzen,lesen,kim,lea,nora}=await umgebung(t)
  const umfrage={titel:'Wann?',optionen:['Heute','Morgen'],mehrfach:false,ohneNamen:false,frist:null}
  const a=aufgabe(lea.name)
  await setzen(lea,'aufgaben',a)
  a.kommentare=[{person:lea.name,zeit:Date.now(),inhalt:loeschungen.wortlaut,umfrage}]
  await setzen(lea,'aufgaben',a,1)
  await umfrageErgebnis(pool,nora,a.id,{vorher:[],auswahl:[1]},'aufgaben',1)
  const ziel='aufgabe/'+a.id+'?kommentar=1'
  const vorher=await lesen(nora,'aufgaben')
  assert.equal(vorher.kommentare[0].geloescht,undefined)
  assert.deepEqual(vorher.kommentare[0].umfrage,umfrage)
  assert.equal((await umfrageErgebnis(pool,nora,a.id,undefined,'aufgaben',1)).ergebnis[1].anzahl,1)
  assert.equal((await geloeschteZiele(pool,[ziel])).size,0)

  await setzen(kim,'aufgaben',{...vorher,kommentare:[loeschungen.leeren(vorher.kommentare[0])]},2)
  assert.equal((await lesen(nora,'aufgaben')).kommentare[0].geloescht,true)
  await assert.rejects(umfrageErgebnis(pool,nora,a.id,undefined,'aufgaben',1),{status:404})
  assert.equal((await pool.query('SELECT umfrage FROM mitte.eintrag WHERE id=$1',[a.id])).rows[0].umfrage,null)
  assert.deepEqual([...await geloeschteZiele(pool,[ziel,'aufgabe/'+a.id+'?kommentar=2','aufgabe/'+a.id,'termin/'+a.id])],[ziel])
})
