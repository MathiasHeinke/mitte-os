import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { pruefumgebung } from './pruefumgebung.mjs'
import { sichern,wiederherstellen } from '../apps/staging/sicherung.mjs'

test('Eine überholte Datenbanksicht darf keine zweite Sicherung hochladen',async t=>{
  const u=await pruefumgebung(t)
  const dateien=[]
  const schreiben=async pfad=>dateien.push(pfad)
  // Der erste Prozess hat seine Lesesicht festgelegt. Genau vor der Sperre schließt
  // ein zweiter Prozess die Sicherung ab und gibt seine Sperre wieder frei.
  const versetzt={async connect(){
    const db=await u.pool.connect()
    return {
      release:()=>db.release(),
      async query(sql,...werte) {
        if (sql.includes('pg_try_advisory_xact_lock')) {
          await db.query('SELECT version FROM mitte.stand')
          assert.equal(await sichern(u.pool,u.speicher,schreiben),true)
        }
        return db.query(sql,...werte)
      }
    }
  }}
  assert.equal(await sichern(versetzt,u.speicher,schreiben),false)
  assert.equal(dateien.length,1)
  assert.equal((await u.pool.query('SELECT 1 FROM mitte.sicherung')).rowCount,1)
})

test('Ein fehlgeschlagener Upload gibt den Tag für den nächsten Versuch frei',async t=>{
  const u=await pruefumgebung(t)
  await assert.rejects(sichern(u.pool,u.speicher,async()=>{throw new Error('Übertragung fehlgeschlagen')}),/Übertragung fehlgeschlagen/)
  assert.equal((await u.pool.query('SELECT 1 FROM mitte.sicherung')).rowCount,0)
  assert.equal(await sichern(u.pool,u.speicher,async()=>{}),true)
})

test('Tagesstand mit Historie, Medien und Konten ist vollständig und nur getrennt wiederherstellbar',async t=>{
  const u=await pruefumgebung(t)
  const ziel=await pruefumgebung(t)
  const id=randomUUID()
  const datei=Buffer.from('Beispielbild')
  const bild='0123456789abcdef'
  const pfad=randomUUID()
  const artikel={id,fassungen:['Alt','Neu'].map(titel=>({titel,inhalt:'![Foto](bild:'+bild+')'}))}
  await u.pool.query("INSERT INTO mitte.konto(mail,name,uid) VALUES ('ada@example.org','Ada',$1)",[randomUUID()])
  await u.pool.query("INSERT INTO mitte.eintrag(bereich,id,fassung,autor,inhalt) VALUES ('dokumente',$1,2,1,$2)",[id,artikel])
  const gegenstimmen={0:['Ada'],1:['Ada']}
  await u.pool.query("INSERT INTO mitte.eintrag(bereich,id,fassung,autor,inhalt,gegenstimmen) VALUES ('fragen',$1,2,1,$2,$3)",
    [randomUUID(),{titel:'Was fehlt?',beitraege:[{inhalt:'Ein Test.'}]},gegenstimmen])
  await u.pool.query("INSERT INTO mitte.bild VALUES ($1,'dokumente',$2,'image/jpeg',$3)",[bild,id,pfad])
  await u.pool.query("INSERT INTO mitte.hinweis(konto,art,ziel,status) VALUES (1,'test','beispiel','offen')")
  await u.pool.query("INSERT INTO mitte.sitzung VALUES ('beispiel',1,now())")
  await u.pool.query("INSERT INTO mitte.einladungslink VALUES (1,'beispiel')")
  await u.pool.query("INSERT INTO mitte.konto(mail,eingeladen_von) VALUES ('gast@example.org',1)")
  const archiv=new Map()
  const schreiben=async (name,puffer)=>archiv.set(name.split('/').slice(3).join('/'),puffer)
  const lauf=()=>sichern(u.pool,u.speicher,schreiben)
  await assert.rejects(lauf(),/Anhang fehlt/)
  assert.equal(archiv.has('stand.json.gz'),false)
  assert.equal((await u.pool.query('SELECT * FROM mitte.sicherung')).rowCount,0)
  u.dateien.set(pfad,datei)
  const versuche=await Promise.all([lauf(),lauf()])
  assert.equal(versuche.filter(Boolean).length,1)
  assert.equal(await lauf(),false)
  assert.equal(archiv.size,2)
  const lesen=name=>archiv.get(name)
  await assert.rejects(wiederherstellen(u.pool,lesen,u.speicher),/nicht leer/)
  await assert.rejects(wiederherstellen(ziel.pool,name=>name.startsWith('dateien')?Buffer.from('Fehler'):lesen(name),ziel.speicher),/beschädigt/)
  assert.equal((await ziel.pool.query('SELECT * FROM mitte.konto')).rowCount,0)
  const bericht=await wiederherstellen(ziel.pool,lesen,ziel.speicher)
  assert.equal(bericht.dateien,1)
  assert.deepEqual(ziel.dateien.get(pfad),datei)
  const wert=async sql=>(await ziel.pool.query(sql)).rows[0]
  assert.deepEqual((await wert("SELECT inhalt FROM mitte.eintrag WHERE bereich='dokumente'")).inhalt,artikel)
  assert.deepEqual((await wert("SELECT gegenstimmen FROM mitte.eintrag WHERE bereich='fragen'")).gegenstimmen,gegenstimmen)
  assert.equal((await wert('SELECT aktiv FROM mitte.konto')).aktiv,false)
  assert.equal((await wert('SELECT status FROM mitte.hinweis')).status,'gesperrt')
  assert.equal((await ziel.pool.query('SELECT * FROM mitte.sitzung')).rowCount,0)
  assert.equal((await ziel.pool.query('SELECT * FROM mitte.einladungslink')).rowCount,0)
  assert.equal((await wert('SELECT eingeladen_von FROM mitte.konto WHERE id=2')).eingeladen_von,1)
  assert.equal((await wert("INSERT INTO mitte.konto(mail) VALUES('neu@example.org') RETURNING id")).id,3)
})
