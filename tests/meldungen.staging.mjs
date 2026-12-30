import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {pruefumgebung} from './pruefumgebung.mjs'
import {sichern,wiederherstellen} from '../apps/staging/sicherung.mjs'
import {teilnahmeAendern,beiAnmeldung,fassung} from '../apps/staging/teilnahme.mjs'
import {zugangPruefen} from '../apps/staging/einwilligung.mjs'
import {meldungBearbeiten,pruefdatei,meldungenLesen} from '../apps/staging/meldungen.mjs'
import {laden,speichern,umfrageErgebnis,bildLesen} from '../apps/staging/daten.mjs'

async function umgebung(t,teilnahmeNora) {
  const {pool,versand}=await pruefumgebung(t)
  async function person(name,verwaltung=false,teilnahme=beiAnmeldung({meinungen:fassung})) {
    const mail=name.toLowerCase()+'@example.org',kennung=randomUUID()
    const {rows:[{id}]}=await pool.query('INSERT INTO mitte.konto(mail,name,uid,verwaltung,teilnahme) VALUES ($1,$2,$3,$4,$5) RETURNING id',[mail,name,randomUUID(),verwaltung,teilnahme])
    await pool.query("INSERT INTO mitte.sitzung(kennung,konto,bis) VALUES($1,$2,now()+interval '1 hour')",[kennung,id])
    return {id,name,mail,kennung,generation:0,verwaltung}
  }
  const kim=await person('Kim',true),lea=await person('Lea'),nora=await person('Nora',false,teilnahmeNora),tom=await person('Tom')
  const setzen=(profil,bereich,wert,fassung=0)=>speichern(pool,profil,
    {aenderungen:[{bereich,fassung,wert:structuredClone(wert)}],bilder:[]},{},versand)
  const lesen=async profil=>(await laden(pool,profil,null,versand)).daten
  const antrag=(bereich,eintrag,nr=0,fassung=1)=>({aktion:'melden',bereich,eintrag,nr,fassung,
    grund:'Bitte diesen Text prüfen',bestaetigt:true})
  const melden=(f,p=nora)=>meldungBearbeiten(pool,p,f)
  const entscheiden=(id,aktion='freigegeben',p=kim)=>meldungBearbeiten(pool,p,{aktion,id,begruendung:'Manuell geprüft'})
  return {pool,kim,lea,nora,tom,setzen,lesen,antrag,melden,entscheiden}
}

test('Kommentar mit Umfrage sofort sperren, fremde Antworten behalten und genau die gemeldete Stelle wiederherstellen',async t=>{
  const {pool,kim,lea,nora,tom,setzen,lesen,antrag,melden,entscheiden}=await umgebung(t)
  const id=randomUUID(),a={id,titel:'Treffen',nummer:1,inhalt:'',erstelltVon:'Lea',kommentare:[],
    status:'offen',fertig:false,person:'',prioritaet:'normal',projekt:''}
  await setzen(lea,'aufgaben',a)
  const umfrage={titel:'Wann?',optionen:['Heute','Morgen'],mehrfach:false,ohneNamen:false,frist:null}
  const bild='0123456789abcdef'
  a.kommentare.push({person:'Lea',zeit:Date.now(),inhalt:'Unsichtbar ![Bild](bild:'+bild+')',umfrage})
  await setzen(lea,'aufgaben',a,1)
  await pool.query("INSERT INTO mitte.bild(id,bereich,eintrag,format,pfad) VALUES($1,'aufgaben',$2,'image/png',$3)",[bild,id,randomUUID()])
  await umfrageErgebnis(pool,nora,id,{vorher:[],auswahl:[0]},'aufgaben',1)
  const ziel=antrag('aufgaben',id,1,2)
  await assert.rejects(melden(ziel,lea),{status:403})
  const parallel=await Promise.allSettled([melden(ziel),melden(ziel)])
  assert.equal(parallel.filter(r=>r.status==='fulfilled').length,1)
  const fall=parallel.find(r=>r.status==='fulfilled').value
  assert.ok(fall.verdeckt)
  for (const p of [lea,nora,tom,kim]) assert.doesNotMatch(JSON.stringify(await lesen(p)),/Unsichtbar|Wann|0123456789abcdef/)
  await assert.rejects(bildLesen(pool,nora,bild,{}),{status:404})
  await assert.rejects(umfrageErgebnis(pool,nora,id,undefined,'aufgaben',1),{status:404})
  assert.deepEqual(await meldungenLesen(pool,tom),[])
  const stand=async p=>(await laden(pool,p,null,{erlaubt:()=>false})).profil
  const liste=await meldungenLesen(pool,kim)
  assert.match(liste[0].text,/Unsichtbar/)
  assert.equal(liste[0].meldeperson,null)
  assert.equal((await meldungenLesen(pool,kim,false,fall.id))[0].meldeperson,'Nora')
  assert.deepEqual((await stand(kim)).pruefstellen,[{id:fall.id,bereich:'aufgaben',eintrag:id,nr:1}])
  for (const p of [lea,tom,nora]) {
    const s=await stand(p)
    assert.equal(s.pruefstellen,undefined)
    const info=s.meldeinfos['aufgaben/'+id+'/1']
    assert.equal(+new Date(info.zeit),+new Date(liste[0].gemeldet))
    assert.equal(info.eigen,p===nora)
    await assert.rejects(meldungenLesen(pool,p,false,fall.id),{status:403})
  }
  assert.equal((await pruefdatei(pool,kim,fall.id,bild,false)).format,'image/png')
  await assert.rejects(pruefdatei(pool,nora,fall.id,bild,false),{status:403})
  assert.doesNotMatch(JSON.stringify(await meldungenLesen(pool,lea)),/Unsichtbar|Nora|Bitte diesen/)
  await assert.rejects(entscheiden(fall.id,'entfernt',nora),{status:403})
  const neu=(await lesen(tom)).aufgaben[0]
  neu.kommentare.push({person:'Tom',zeit:Date.now(),inhalt:'Bleibt'})
  await setzen(tom,'aufgaben',neu,3)
  await entscheiden(fall.id)
  await assert.rejects(entscheiden(fall.id),{status:409})
  await assert.rejects(pruefdatei(pool,kim,fall.id,bild,false),{status:404})
  const danach=(await lesen(lea)).aufgaben[0]
  assert.equal(danach.kommentare[0].inhalt,a.kommentare[0].inhalt)
  assert.equal(danach.kommentare[1].inhalt,'Bleibt')
  assert.equal((await umfrageErgebnis(pool,nora,id,undefined,'aufgaben',1)).ergebnis[0].anzahl,1)
  await assert.rejects(melden({...ziel,fassung:5}),{status:409})
  const erneut=await melden({...ziel,fassung:5},tom)
  assert.equal(erneut.verdeckt,false)
  assert.match((await lesen(nora)).aufgaben[0].kommentare[0].inhalt,/Unsichtbar/)
  await entscheiden(erneut.id,'entfernt')
  assert.doesNotMatch(JSON.stringify((await lesen(nora)).aufgaben),/Unsichtbar|Wann/)
  assert.equal((await pool.query('SELECT 1 FROM mitte.meldung WHERE original IS NOT NULL')).rowCount,0)
})

test('Nur Beteiligte können genau eine private Nachricht nach ausdrücklicher Bestätigung vorlegen',async t=>{
  const {pool,kim,lea,nora,tom,setzen,lesen,antrag,melden,entscheiden}=await umgebung(t)
  const id=randomUUID()
  for (const [schluessel,inhalt] of [[id,'Gemeldeter Wortlaut'],[randomUUID(),'Vertraulicher Rest']]) {
    await setzen(lea,'nachrichten',{id:schluessel,von:'Lea',an:'Nora',zeit:Date.now(),inhalt,gelesen:[]})
  }
  const f=antrag('nachrichten',id)
  await assert.rejects(melden(f),{status:400})
  f.privat=true
  await assert.rejects(melden(f,tom),{status:404})
  await assert.rejects(melden(f,kim),{status:404})
  const fall=await melden(f)
  assert.equal((await meldungenLesen(pool,kim))[0].text,'Gemeldeter Wortlaut')
  assert.equal((await meldungenLesen(pool,kim,false,fall.id))[0].meldeperson,null)
  assert.deepEqual((await laden(pool,kim,null,{erlaubt:()=>false})).profil.pruefstellen,[])
  assert.deepEqual((await lesen(kim)).nachrichten,[])
  assert.doesNotMatch(JSON.stringify(await lesen(nora)),/Gemeldeter Wortlaut/)
  await entscheiden(fall.id,'entfernt')
  assert.match(JSON.stringify(await lesen(nora)),/Vertraulicher Rest/)
  assert.doesNotMatch(JSON.stringify(await meldungenLesen(pool,kim)),/Gemeldeter Wortlaut/)
  await assert.rejects(meldungenLesen(pool,{...kim,freigabe:randomUUID()}),{status:403})
})

test('Ein betroffener Admin sieht weder den Namen noch den vertraulichen Meldegrund',async t=>{
  const {pool,kim,setzen,antrag,melden}=await umgebung(t)
  const id=randomUUID()
  await setzen(kim,'fragen',{id,titel:'Titel',person:'Kim',grund:'Original',zeit:Date.now(),projekt:'',entwurf:'',verlauf:[],beitraege:[]})
  const m=await melden(antrag('fragen',id))
  assert.deepEqual(await meldungenLesen(pool,kim,false,m.id),[])
  const [fall]=await meldungenLesen(pool,kim)
  assert.equal(fall.betroffen,true)
  assert.equal(fall.grund,null)
  assert.equal(fall.meldeperson,null)
  assert.equal(fall.text,undefined)
  assert.deepEqual((await laden(pool,kim,null,{erlaubt:()=>false})).profil.pruefstellen,[])
})

test('Startbeitrag kann während der Prüfung nicht überschrieben werden. Veraltete Rechte gelten nicht',async t=>{
  const {pool,kim,lea,nora,setzen,lesen,antrag,melden,entscheiden}=await umgebung(t)
  const id=randomUUID(),f={id,titel:'Sichtbarer Titel',person:'Lea',grund:'Original',zeit:Date.now(),projekt:'',entwurf:'',verlauf:[],beitraege:[]}
  await setzen(lea,'fragen',f)
  const fall=await melden(antrag('fragen',id))
  const aktuell=(await lesen(nora)).fragen[0]
  assert.doesNotMatch(JSON.stringify(aktuell),/Sichtbarer Titel|Original/)
  await assert.rejects(setzen(lea,'fragen',{...aktuell,titel:'Neuer Titel',bearbeitet:true},2))
  await pool.query('UPDATE mitte.konto SET verwaltung=false WHERE id=$1',[kim.id])
  await assert.rejects(entscheiden(fall.id),{status:401})
  await assert.rejects(meldungenLesen(pool,kim),{status:401})
})

test('Wiederherstellung erhält die Sperre und das gemeldete Profilfoto für die Prüfung',async t=>{
  const {pool,lea,antrag,melden}=await umgebung(t)
  const ziel=await pruefumgebung(t)
  const id=randomUUID(),foto='abcdef0123456789',pfad=randomUUID()
  await pool.query("INSERT INTO mitte.eintrag(bereich,id,fassung,autor,inhalt) VALUES ('profil',$1,1,$2,$3)",
    [id,lea.id,{foto,beitrag:'Beispiel'}])
  await pool.query("INSERT INTO mitte.bild(id,bereich,eintrag,format,pfad) VALUES($1,'profil',$2,'image/jpeg',$3)",
    [foto,id,pfad])
  const fall=await melden(antrag('profil',id))
  const archiv=new Map()
  await sichern(pool,{lesen:async p=>{assert.equal(p,pfad);return Buffer.from('Beispielbild')}},
    async (name,puffer)=>archiv.set(name.split('/').slice(3).join('/'),puffer))
  await wiederherstellen(ziel.pool,name=>archiv.get(name),ziel.speicher)
  const {rows:[r]}=await ziel.pool.query(`SELECT e.inhalt,m.original,b.pfad FROM mitte.meldung m
    JOIN mitte.eintrag e ON m.eintrag=e.id JOIN mitte.bild b ON b.eintrag=e.id
    WHERE m.id=$1 AND m.stand='offen' AND m.verdeckt`,[fall.id])
  assert.equal(r.inhalt.foto,undefined)
  assert.equal(r.original.inhalt.foto,foto)
  assert.equal(r.pfad,pfad)
})

test('Bei einer Meldung in der Historie bleibt die aktuelle Artikelfassung unberührt',async t=>{
  const {lea,nora,setzen,lesen,antrag,melden,entscheiden}=await umgebung(t)
  const id=randomUUID(),version=titel=>({id:randomUUID(),titel,person:'Lea',zeit:Date.now(),inhalt:'Text '+titel})
  const artikel={id,fassungen:[version('Alt')],kommentare:[]}
  await setzen(lea,'dokumente',artikel)
  artikel.fassungen.push(version('Neu'))
  await setzen(lea,'dokumente',artikel,1)
  const fall=await melden(antrag('dokumente',id,-1,2))
  const danach=(await lesen(nora)).dokumente[0]
  assert.equal(danach.fassungen[1].titel,'Neu')
  assert.doesNotMatch(JSON.stringify(danach),/Alt/)
  await entscheiden(fall.id)
  assert.equal((await lesen(nora)).dokumente[0].fassungen[0].inhalt,'Text Alt')
})

test('Private Termine brauchen eine eigene Freigabe und werden nur in ihrem Dienst geprüft',async t=>{
  const {pool,kim,lea,nora,tom,antrag,melden,entscheiden}=await umgebung(t)
  const id=randomUUID(),termin={id,kreis:[lea.id,nora.id],titel:'Vertraulicher Termin',ort:{art:'link',wert:'https://example.org/'},
    version:0,von:lea.id,antworten:{},zeiten:[Date.now()+3600000]}
  await pool.query('INSERT INTO mitte.termin(id,inhalt) VALUES($1,$2)',[id,termin])
  const f={...antrag('termine',id,0,0),privat:true}
  await assert.rejects(melden(f,tom),{status:404})
  await assert.rejects(meldungBearbeiten(pool,nora,f,true),{status:404})
  const fall=await melden(f)
  assert.deepEqual(await meldungenLesen(pool,kim,true),[])
  const lesen=async()=>(await pool.query('SELECT inhalt FROM mitte.termin WHERE id=$1',[id])).rows[0].inhalt
  assert.doesNotMatch(JSON.stringify(await lesen()),/Vertraulicher|example.org/)
  await entscheiden(fall.id)
  assert.deepEqual((await lesen()).ort,termin.ort)
})

test('Der Meldeweg prüft Grenzen, Rollen und Sitzungen',async t=>{
  const {kim,lea,nora,setzen,antrag,melden,entscheiden}=await umgebung(t)
  for (let n=0;n<7;n++) {
    const id=randomUUID()
    await setzen(lea,'fragen',{id,titel:'Frage '+n,grund:'Schutz',person:'Lea',zeit:Date.now(),projekt:'',entwurf:'',verlauf:[],beitraege:[]})
    const f=antrag('fragen',id)
    if (!n) {
      const fall=await melden(f,kim)
      await assert.rejects(entscheiden(fall.id),{status:403})
      await assert.rejects(melden(f,{...nora,kennung:randomUUID()}),{status:401})
      await assert.rejects(melden({...f,bestaetigt:false}))
      await assert.rejects(melden({...f,aktion:'entfernt'}))
    } else if (n===6) await assert.rejects(melden(f),{status:429})
    else await melden(f)
  }
  await assert.rejects(melden(antrag('fragen',randomUUID())),{status:404})
})

test('Widerruf erscheint ausschließlich bei der Verwaltung und lässt sich nicht mit altem Stand quittieren',async t=>{
  const {pool,kim,nora,tom}=await umgebung(t,null)
  const f={fassung,aktiv:true,bisher:null}
  const a=await teilnahmeAendern(pool,nora,f)
  const w=await teilnahmeAendern(pool,nora,{...f,aktiv:false,bisher:a.zeit})
  const stand=async p=>(await laden(pool,p,null,{erlaubt:()=>false})).profil
  assert.equal((await stand(tom)).widerrufe,undefined)
  assert.equal((await stand(kim)).widerrufe[0].id,nora.id)
  const b={aktion:'widerruf-geprueft',konto:nora.id,zeit:w.zeit,bestaetigt:true}
  await assert.rejects(teilnahmeAendern(pool,kim,{...b,bestaetigt:false}),{name:'ZodError'})
  await assert.rejects(teilnahmeAendern(pool,tom,b),{status:403})
  await teilnahmeAendern(pool,kim,b)
  await assert.rejects(teilnahmeAendern(pool,kim,b),{status:409})
  assert.deepEqual((await stand(kim)).widerrufe,[])
})

test('Alte Einwilligung und bisherige Hinweise öffnen den Arbeitsbereich nicht',async t=>{
  const alt={aktiv:true,fassung:'veraltet',zeit:new Date().toISOString()}
  const teilnahme={meinungen:[alt],hinweis:{zeit:alt.zeit}}
  const {pool,nora,setzen}=await umgebung(t,teilnahme)
  const stand=async()=>(await pool.query('SELECT teilnahme FROM mitte.konto WHERE id=$1',[nora.id])).rows[0].teilnahme
  const wahl={fassung,aktiv:true,bisher:alt.zeit}
  const frage={id:randomUUID(),person:nora.name,titel:'Ort',grund:'Wo?',zeit:Date.now(),projekt:'',entwurf:'',verlauf:[],beitraege:[]}
  const altesProfil={...nora,ohneMeinung:true,sachlichSeit:alt.zeit}
  await assert.rejects(setzen(altesProfil,'fragen',frage),{status:412})
  // Eine bereits begonnene Webanfrage darf auch ohne politische Eingabe nicht durchkommen.
  const aufgabe={id:randomUUID(),titel:'Test',nummer:1,inhalt:'',erstelltVon:'Nora',kommentare:[],
    status:'offen',fertig:false,person:'',prioritaet:'normal',projekt:''}
  await assert.rejects(setzen({...nora,eingewilligt:true},'aufgaben',aufgabe),{status:412})
  await assert.rejects(teilnahmeAendern(pool,{...nora,freigabe:randomUUID()},wahl),{status:403})
  await assert.rejects(teilnahmeAendern(pool,nora,{...wahl,fassung:alt.fassung}),{name:'ZodError'})
  await assert.rejects(teilnahmeAendern(pool,nora,{...wahl,bisher:null}),{status:409})
  assert.deepEqual(await stand(),teilnahme)
  const ja=await teilnahmeAendern(pool,nora,wahl)
  assert.deepEqual((await stand()).meinungen,[alt,ja])
  await assert.rejects(teilnahmeAendern(pool,nora,wahl),{status:409})
  await setzen(nora,'fragen',frage)
})

test('Ein Bestandskonto braucht ein eigenes Ja. Widerruf sperrt auch die andere Sitzung sofort',async t=>{
  const {pool,browser,konten,faktoren}=await pruefumgebung(t)
  const mail='nora@example.org',uid=randomUUID(),passwort=randomUUID()
  const {rows:[konto]}=await pool.query("INSERT INTO mitte.konto(mail,name,uid,teilnahme) VALUES ($1,'Nora',$2,NULL) RETURNING id",[mail,uid])
  konten.set(uid,passwort)
  faktoren.add(uid)
  const anmelden=async()=>{
    const b=browser()
    assert.equal((await b('/anmelden',{mail,passwort})).headers.get('location'),'/zweiter-faktor')
    assert.equal((await b('/zweiter-faktor',{code:'123456'})).headers.get('location'),'/os/')
    return b
  }
  const a=await anmelden(),b=await anmelden()
  const stand=async()=>(await pool.query('SELECT teilnahme FROM mitte.konto WHERE id=$1',[konto.id])).rows[0].teilnahme
  const gesperrt=async()=>{
    const r=await a('/api/stand')
    assert.equal(r.status,412)
    assert.deepEqual(await r.json(),{nurKonto:{id:konto.id,mail,verwaltung:false,testbetrieb:false}})
    assert.equal((await a('/api/termine')).status,412)
    assert.equal((await a('/api/sitzungen')).status,200)
  }
  const id=randomUUID(),frage={id,person:'Nora',titel:'Ort',grund:'Wo?',zeit:Date.now(),projekt:'',entwurf:'',verlauf:[],beitraege:[],
    umfrage:{optionen:['Hamburg','Berlin'],mehrfach:false,ohneNamen:true,frist:null}}
  const speichern=()=>a('/api/stand',{ohneMeinung:true,aenderungen:[{bereich:'fragen',fassung:0,wert:frage}],bilder:[]},konto.id)
  const abstimmen=(auswahl,vorher=[])=>a('/api/umfragen/'+id,{auswahl,vorher},konto.id)
  const entscheiden=(aktiv,bisher)=>b('/api/teilnahme',{fassung,aktiv,bisher},konto.id)
  await gesperrt()
  assert.equal((await speichern()).status,412)
  assert.equal(await stand(),null)
  const ja=await entscheiden(true,null)
  assert.equal(ja.status,200)
  const zustimmung=await ja.json()
  assert.equal((await speichern()).status,200)
  assert.equal((await abstimmen([1])).status,200)
  const nein=await entscheiden(false,zustimmung.zeit)
  assert.equal(nein.status,200)
  const widerruf=await nein.json()
  await gesperrt()
  await assert.rejects(zugangPruefen(pool,{...konto,eingewilligt:true}),{status:412})
  assert.equal((await a('/api/umfragen/'+id)).status,412)
  assert.equal((await abstimmen([0],[1])).status,412)
  assert.equal((await abstimmen([],[1])).status,412)
  const erneut=await entscheiden(true,widerruf.zeit)
  assert.equal(erneut.status,200)
  assert.deepEqual((await (await a('/api/umfragen/'+id)).json()).eigene,[1])
  assert.deepEqual((await (await abstimmen([],[1])).json()).eigene,[])
  const aktuell=await stand()
  assert.deepEqual(aktuell.meinungen,[zustimmung,widerruf,await erneut.json()])
  assert.equal(aktuell.offen,widerruf.zeit)
})
