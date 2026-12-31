import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {beiAnmeldung,fassung} from '../apps/staging/teilnahme.mjs'
import {pruefumgebung} from './pruefumgebung.mjs'
import {iphone,iosTest} from './iphone.mjs'

// Die bisherige Fachlogik aus einer gesonderten Arbeitskopie laden.
// Aufruf mit dem geprüften Stand aus dokumentation/iphone-daten.md.
test('Der bisherige Webdienst kann nach den iPhone-Migrationen lesen und schreiben',async t=>{
  assert.ok(process.argv[2],'Pfad zur bisherigen Version fehlt')
  const ort=pathToFileURL(resolve(process.argv[2],'apps/staging/daten.mjs'))
  assert.notEqual(ort.href,new URL('../apps/staging/daten.mjs',import.meta.url).href)
  const alt=await import(ort.href)
  const u=await pruefumgebung(t,0,false,false,'127.0.0.1',undefined,undefined,false,false,false,undefined,iosTest())
  const uid=randomUUID(),mail='kim@example.org',name='Kim',passwort=randomUUID()
  const {rows:[{id}]}=await u.pool.query('INSERT INTO mitte.konto(uid,mail,name,teilnahme) VALUES($1,$2,$3,$4) RETURNING id',[uid,mail,name,beiAnmeldung({meinungen:fassung})])
  u.konten.set(uid,passwort)
  u.faktoren.add(uid)
  const {aufruf}=await iphone(u,{mail,passwort})
  const weg='/api/v1/tasks'
  const pfad=await aufruf(weg,{titel:'Übernahme prüfen',person:name},'POST',{'Idempotency-Key':randomUUID()})
  assert.equal(pfad.status,200)
  const neu=await pfad.json()
  const profil={id,name,mail,generation:0,verwaltung:false,kennung:randomUUID()}
  await u.pool.query("INSERT INTO mitte.sitzung(kennung,konto,bis) VALUES($1,$2,now()+interval '1 hour')",[profil.kennung,id])
  const laden=async()=>alt.laden(u.pool,profil,null,u.versand)
  const {daten}=await laden()
  assert.equal(daten.aufgaben[0].id,neu.id)
  const wert={...daten.aufgaben[0],status:'arbeit'}
  await alt.speichern(u.pool,profil,{aenderungen:[{bereich:'aufgaben',fassung:neu.fassung,wert}],bilder:[]},u.speicher,u.versand)
  const adresse=weg+'/'+neu.id
  const sichtbar=await (await aufruf(adresse)).json()
  assert.equal(sichtbar.status,'arbeit')
  assert.equal(sichtbar.fassung,2)
  const fertig=await aufruf(adresse+'/status',{fassung:2,status:'fertig'},'PUT',{'Idempotency-Key':randomUUID()})
  assert.equal(fertig.status,200)
  const ende=await laden()
  assert.equal(ende.daten.aufgaben[0].fertig,true)
  assert.equal(ende.fassungen['aufgaben/'+neu.id],3)
})
