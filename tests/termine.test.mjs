import test from 'node:test'
import assert from 'node:assert/strict'
import ICAL from 'ical.js'
import PostalMime from 'postal-mime'
import {kalendermail} from '../apps/api/versand.mjs'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {registrierung} from './profil.mjs'
import {lokalerDienst} from '../apps/api/dienst.mjs'
import {konferenzZugang,einlass,wartebereich} from '../apps/api/konferenz.mjs'
import {neuerTermin,terminAendern,kalender,terminbrief} from '../apps/api/termine.mjs'
import {umfragePruefen} from '../apps/api/umfragen.mjs'
import {umfrageVerweis} from '../apps/mcp/darstellung.mjs'

const ich={id:1,name:'Kim Beispiel',verwaltung:true}
const leute=[ich.name,'Max Beispiel','Lea Beispiel'].map((name,i)=>({name,konto:i+1,status:'aktiv'}))
const zeit=Math.ceil(Date.now()/60000)*60000+300000
const ort={art:'livekit'}
const plan={titel:'Offene Runde',zeiten:[zeit,zeit+3600000],dauer:45,gaeste:[2],ort}
const anlegen=(werte={},daten)=>neuerTermin({...plan,...werte},ich,daten,leute)
const festlegen={aktion:'festlegen',version:0,zeit,ort}

test('Zentrale Meinungsbilder erfordern eine Frist und eine Diskussion. KI-Apps können die Kennzeichnung lesen',()=>{
  const umfrage={optionen:['Ja','Nein'],zentral:true,mehrfach:false,ohneNamen:false,frist:zeit}
  const frage={titel:'Ein Treffen?',person:ich.name,umfrage}
  umfragePruefen(frage,null,ich)
  assert.equal(umfrageVerweis('diskussionen','a',frage).umfrage.zentral,true)
  assert.throws(()=>umfragePruefen({...frage,umfrage:{...umfrage,frist:null}},null,ich),{status:400})
  assert.throws(()=>umfragePruefen({...frage},null,{...ich,freigabe:true,rechte:['mitte.schreiben','mitte.umfragen']}),{status:403})
  assert.throws(()=>umfragePruefen({...frage,umfrage:{...umfrage,titel:'Test'}},null,ich,'nachrichten'),{status:400})
})

test('Terminvorschläge, Orte und Einladungen werden serverseitig geprüft',()=>{
  for (const werte of [{zeiten:[zeit,zeit]},{zeiten:[60000]},{gaeste:[1]},{gaeste:[9]},{gaeste:[2,2]},
    {ort:{art:'link',wert:'kein Link'}},{ort:{art:'link',wert:'http://example.org'}},{ort:{art:'link',wert:'https://kim@example.org'}},{titel:'A\r\nB'}]) {
    assert.throws(()=>anlegen(werte),{status:400})
  }
  assert.throws(()=>neuerTermin({...plan,gaeste:[2,3],alle:true},{...ich,verwaltung:false},null,leute),{status:403})
  assert.throws(()=>neuerTermin({...plan,gaeste:[2,3]},{...ich,verwaltung:false},null,leute),{status:403})
  const quelle={art:'chat',id:'a'}
  const daten={nachrichten:[{id:'a',von:ich.name,an:leute[1].name}]}
  assert.deepEqual(anlegen({quelle},daten).kreis,[1,2])
  assert.throws(()=>anlegen({quelle,gaeste:[3]},daten),{status:403})
  assert.throws(()=>anlegen({quelle},{nachrichten:[]}),{status:404})
})

test('Ein fester Termin ist sofort bestätigt, ein einzelner Vorschlag bleibt offen',()=>{
  const quelle={art:'wissen',id:'artikel'}
  const daten={dokumente:[{id:quelle.id}]}
  const einzeln={zeiten:[zeit],quelle}
  const t=anlegen({...einzeln,fest:true},daten)
  assert.equal(t.zeit,zeit)
  assert.equal(anlegen(einzeln,daten).zeit,undefined)
  assert.equal(t.folge,0)
  assert.match(kalender(t,'https://example.org','test@example.org'),/STATUS:CONFIRMED/)
  assert.throws(()=>anlegen({fest:true}),{status:400})
  assert.throws(()=>anlegen({...einzeln,fest:true},{}),{status:404})
  assert.throws(()=>terminAendern(t,{aktion:'antwort',version:0,werte:['ja']},2),{status:409})
  assert.equal(terminAendern(t,{...festlegen,zeit:zeit+60000},1).folge,1)
})

test('Gleichzeitige Antworten bleiben erhalten. Nur die einladende Person darf den aktuellen Stand bestätigen',()=>{
  const t=anlegen()
  const b={aktion:'antwort',version:0,werte:['ja','nein'],vorher:null}
  const a=terminAendern(t,b,1)
  const c=terminAendern(a,{...b,werte:['nein','ja']},2)
  assert.deepEqual(c.antworten,{1:['ja','nein'],2:['nein','ja']})
  assert.equal(c.zeit,undefined)
  assert.throws(()=>terminAendern(c,b,2),{status:409})
  assert.throws(()=>terminAendern(c,festlegen,1),{status:409})
  assert.throws(()=>terminAendern(c,{...festlegen,version:2},2),{status:403})
  assert.throws(()=>terminAendern(c,{...festlegen,version:2,zeit:zeit+60000},1),{status:400})
  const fest=terminAendern(c,{...festlegen,version:2},1)
  assert.throws(()=>terminAendern(fest,{...b,version:3},2),{status:409})
  assert.throws(()=>terminAendern(fest,{aktion:'absagen',version:3},3),{status:404})
})

test('Jede Zeit lässt sich unabhängig beantworten, auch in zwei Fenstern',()=>{
  const b={aktion:'antwort',zeit,wahl:'ja',vorher:null,version:0}
  const t=anlegen()
  const a=terminAendern(t,b,2)
  assert.deepEqual(a.antworten[2],['ja',null])
  assert.equal(terminAendern(a,b,2).version,1)
  const c=terminAendern(a,{...b,zeit:plan.zeiten[1],wahl:'nein'},2)
  assert.deepEqual(c.antworten[2],['ja','nein'])
  assert.throws(()=>terminAendern(c,{...b,wahl:'vielleicht'},2),{status:409})
  const d=terminAendern(c,{...b,vorher:'ja',wahl:'vielleicht',version:2},2)
  assert.deepEqual(d.antworten[2],['vielleicht','nein'])
  assert.throws(()=>terminAendern(t,b,3),{status:404})
  assert.throws(()=>terminAendern(t,b,1,zeit),{status:409})
  assert.throws(()=>terminAendern(t,{...b,zeit:zeit+60000},1),{status:409})
  assert.throws(()=>terminAendern(terminAendern(t,festlegen,1),b,2),{status:409})
  assert.throws(()=>terminAendern({...t,abgesagt:true},b,1),{status:409})
})

test('Geänderte Vorschläge behalten nur Stimmen zu unveränderten Zeiten. Alte Fenster dürfen sie nicht verschieben',()=>{
  const alt={aktion:'antwort',version:0,werte:['ja','nein'],vorher:null}
  const a=terminAendern(anlegen(),alt,2)
  const neu=zeit+60000
  const b={aktion:'vorschlaege',version:1,zeiten:[plan.zeiten[1],neu,zeit]}
  const t=terminAendern(a,b,1)
  assert.deepEqual(t.zeiten,[zeit,neu,plan.zeiten[1]])
  assert.deepEqual(t.antworten[2],['ja',null,'nein'])
  const ersetzen=terminAendern(a,{...b,zeiten:[neu,plan.zeiten[1]]},1)
  assert.deepEqual(ersetzen.antworten[2],[null,'nein'])
  assert.throws(()=>terminAendern(ersetzen,alt,1),{status:409})
  assert.throws(()=>terminAendern(ersetzen,{aktion:'antwort',version:1,zeit,wahl:'ja',vorher:null},1),{status:409})
  assert.deepEqual(terminAendern(ersetzen,{...alt,version:2},1).antworten[1],alt.werte)
  assert.deepEqual(terminAendern(a,{...b,zeiten:[neu]},1).antworten,{})
  assert.throws(()=>terminAendern(a,b,2),{status:403})
  assert.throws(()=>terminAendern(a,{...b,version:0},1),{status:409})
  for (const zeiten of [[],[neu,neu],[neu+1],[60000],Array.from({length:13},(_,i)=>neu+60000*i)]) {
    assert.throws(()=>terminAendern(a,{...b,zeiten},1),{status:400})
  }
  assert.throws(()=>terminAendern(a,{...b,zeiten:[neu]},1,zeit),{status:409})
  assert.deepEqual(terminAendern(a,b,1,zeit).antworten[2],['ja',null,'nein'])
  assert.throws(()=>terminAendern(a,b,1,plan.zeiten[1]),{status:409})
  assert.throws(()=>terminAendern({...a,abgesagt:true},b,1),{status:409})
  assert.throws(()=>terminAendern({...a,zeit},b,1),{status:409})
})

test('Feste Termine trennen Teilnahme von der Umfrage und behalten Zusagen nur bei gleicher Zeit',()=>{
  const t=terminAendern(anlegen(),festlegen,1)
  const ja={aktion:'teilnahme',wahl:'ja',vorher:null,version:1,folge:0}
  assert.throws(()=>terminAendern(t,ja,1),{status:403})
  assert.throws(()=>terminAendern(t,ja,3),{status:404})
  assert.throws(()=>terminAendern(t,{...ja,konto:1},2),{status:400})
  assert.throws(()=>terminAendern(t,ja,2,t.zeit+t.dauer*60000),{status:409})
  const zugesagt=terminAendern(t,ja,2)
  assert.equal(terminAendern(zugesagt,ja,2).version,2)
  assert.throws(()=>terminAendern(zugesagt,{...ja,wahl:'nein'},2),{status:409})
  const verlegt=terminAendern(zugesagt,{...festlegen,version:2,ort:{art:'adresse',wert:'Forum'}},1)
  assert.equal(verlegt.teilnahmen[2].wahl,'ja')
  const verschoben=terminAendern(verlegt,{...festlegen,version:3,zeit:zeit+60000},1)
  assert.equal(verschoben.teilnahmen,undefined)
  assert.throws(()=>terminAendern(verschoben,ja,2),{status:409})
})

test('Einladungen behalten die Kennung bei Änderung und Absage. Der Link enthält keinen Zugangsschlüssel',()=>{
  const t=terminAendern(anlegen({titel:'Änderung, '+'ü'.repeat(80)}),festlegen,1)
  const a=terminAendern(t,{...festlegen,zeit:zeit+60000,version:1},1)
  const b=terminAendern(a,{aktion:'absagen',version:2},1)
  for (const [folge,termin] of [t,a,b].entries()) {
    const ics=kalender(termin,'http://127.0.0.1:4319','kim@example.org')
    assert.ok(ics.split('\r\n').every(z=>Buffer.byteLength(z)<=75))
    const inhalt=ics.replaceAll('\r\n ','')
    assert.ok(inhalt.includes('UID:'+t.id+'@mitte.de'))
    assert.ok(inhalt.includes('SEQUENCE:'+folge))
    assert.ok(inhalt.includes(b===termin?'METHOD:CANCEL':'METHOD:REQUEST'))
    assert.equal(inhalt.includes('/os/konferenz/'+t.id),termin!==b)
    assert.doesNotMatch(inhalt,/token|secret|livekit\.cloud/i)
  }
  assert.throws(()=>terminAendern(b,{...festlegen,version:3},1),{status:409})
})

test('Die Kalenderpost enthält jeden Link genau einmal, kein Bild und nur für die Organisation alle Gäste',async()=>{
  const t=terminAendern(anlegen({gaeste:[2,3]}),festlegen,1)
  const basis='https://example.org'
  const personen=[{id:2,name:'Mäx, Beispiel',mail:'max@example.org'},
    {id:3,name:'Lea"\r\nATTENDEE:abc',mail:'lea@example.org'}, {id:4,name:'Keine Einladung',mail:'andere@example.org'}]
  const datei=(konto,mail)=>kalender(t,basis,mail,konto,'antwort@example.org',false,personen)
  const inhalt=datei(1,'kim@example.org')
  assert.ok(inhalt.split('\r\n').every(z=>Buffer.byteLength(z)<=75))
  const eintrag=new ICAL.Component(ICAL.parse(inhalt)).getFirstSubcomponent('vevent')
  const gaeste=eintrag.getAllProperties('attendee')
  assert.deepEqual(gaeste.map(g=>g.getFirstValue()),['mailto:kim@example.org','mailto:max@example.org','mailto:lea@example.org'])
  assert.deepEqual(gaeste.map(g=>g.getParameter('partstat')),['ACCEPTED','NEEDS-ACTION','NEEDS-ACTION'])
  assert.equal(gaeste[1].getParameter('cn'),'Mäx, Beispiel')
  assert.equal(eintrag.getFirstPropertyValue('location'),basis+'/os/konferenz/'+t.id)
  assert.equal(eintrag.getFirstPropertyValue('description'),'Termindetails und Antworten in MITTE OS → '+basis+'/os/termine/'+t.id)
  assert.equal(inhalt.replaceAll('\r\n ','').split(basis).length,3)
  assert.doesNotMatch(inhalt,/RSVP=TRUE|andere@example/)
  assert.doesNotMatch(datei(2,'max@example.org'),/kim@example|lea@example|andere@example/)
  const brief=terminbrief(t,basis,'Kim',false,true)
  const mail=await PostalMime.parse(await kalendermail('kim@example.org',brief.titel,brief.text,brief.html,inhalt,'antwort@example.org'))
  assert.doesNotMatch(mail.html,/cid:|data:image|<img\b/)
  assert.deepEqual(mail.attachments.map(a=>a.mimeType).sort(),['application/ics','text/calendar'])
  assert.equal(mail.attachments.find(a=>a.mimeType==='text/calendar').method,'REQUEST')
})

test('Erst ab Terminende darf jede eingeladene Person den Eintrag für sich ausblenden',()=>{
  const t=terminAendern(anlegen(),festlegen,1)
  const ende=zeit+t.dauer*60000
  const befehl={aktion:'ausblenden',version:t.version}
  assert.throws(()=>terminAendern(t,befehl,1,ende-1),{status:409})
  assert.throws(()=>terminAendern(t,befehl,3,ende),{status:404})
  const a=terminAendern(t,befehl,2,ende)
  assert.deepEqual(a,{...t,ausgeblendet:[2]})
  assert.deepEqual(terminAendern(a,befehl,2,ende),a)
  assert.deepEqual(terminAendern(a,befehl,1,ende).ausgeblendet,[2,1])
})

test('Der LiveKit-Zugang gilt nur für die Person, den Raum und eine kurze Beitrittsfrist',async()=>{
  const umgebung={LIVEKIT_API_KEY:'test',LIVEKIT_API_SECRET:randomUUID(),LIVEKIT_URL:'wss://mitte-test.livekit.cloud'}
  const zugang=konferenzZugang(umgebung)
  assert.equal(konferenzZugang({...umgebung,LIVEKIT_URL:'ws://example.org'}),undefined)
  const t=anlegen()
  const fest=terminAendern(t,festlegen,1)
  for (const [termin,person,jetzt] of [[t,ich],[fest,{id:3}],[fest,ich,zeit-16*60000],[fest,ich,zeit+45*60000],[fest,ich,zeit+60*60000],[{...fest,abgesagt:true},ich]]) {
    await assert.rejects(einlass(termin,person,zugang,jetzt),{status:403})
  }
  const karte=await einlass(fest,ich,zugang)
  const daten=JSON.parse(Buffer.from(karte.token.split('.')[1],'base64url'))
  assert.equal(daten.video.room,'termin-'+t.id+'-0')
  assert.equal(daten.video.roomJoin,true)
  assert.ok(!daten.video.roomAdmin)
  assert.equal(daten.video.canPublishData,true)
  assert.equal(daten.sub,'mitglied-1')
  assert.ok(daten.exp*1000<=Date.now()+120000)
})

test('Gäste ändern erfordert die Organisation, die aktuelle Fassung und bei Chats die ursprüngliche Runde',()=>{
  const t=anlegen()
  const befehl={aktion:'gaeste',gaeste:[3],version:0}
  const kontext={profil:ich,mitglieder:leute}
  const aendern=(t,b,k=1,ctx=kontext)=>terminAendern(t,b,k,Date.now(),ctx)
  assert.throws(()=>aendern(t,befehl,2),{status:403})
  for (const gaeste of [[],[1],[2,2],[6]]) assert.throws(()=>aendern(t,{...befehl,gaeste}),{status:400})
  assert.throws(()=>aendern(t,{...befehl,gaeste:[2,3]},1,{...kontext,profil:{...ich,verwaltung:false}}),{status:403})
  const daten={nachrichten:[{id:'a',von:ich.name,an:leute[1].name}]}
  const chat=anlegen({quelle:{art:'chat',id:'a'}},daten)
  assert.throws(()=>aendern(chat,befehl,1,{...kontext,daten}),{status:403})
  const antwort=aendern(t,{aktion:'antwort',werte:['ja','nein'],version:0},2)
  assert.throws(()=>aendern(antwort,befehl),{status:409})
  const neu=aendern(antwort,{...befehl,version:1})
  assert.deepEqual(neu.kreis,[1,3])
  assert.deepEqual(neu.antworten,{})
  const fest=anlegen({fest:true,zeiten:[zeit]})
  const alleine=aendern(fest,{...festlegen,gaeste:[]})
  assert.deepEqual(alleine.kreis,[1])
  assert.equal(alleine.terminstand,fest.geaendert)
  assert.throws(()=>aendern(alleine,{aktion:'teilnahme',wahl:'ja',version:1,vorher:null,folge:0},2),{status:404})
})

test('Eingelassene Gäste überstehen eine kurze Störung nach dem letzten Statusabruf',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  const zugang={key:'test',secret:randomUUID(),url:'ws://127.0.0.1:7880',lokal:true}
  const termin=anlegen({fest:true,zeiten:[zeit]})
  const gast={id:3,name:'Lea'}
  const w=wartebereich(zugang,()=>termin,{getParticipant:async()=>({state:2})})
  const {anfrage}=await w.bearbeiten(termin.id,gast,{aktion:'anfragen'})
  await w.bearbeiten(termin.id,ich,{aktion:'zulassen',anfrage})
  const abrufen=aktion=>w.bearbeiten(termin.id,gast,{aktion,anfrage})
  await abrufen('beitreten')
  // Nach 15 Sekunden beginnt die Prüfung, nach weiteren zehn läuft sie ab.
  t.mock.timers.tick(15000+10000+55000)
  assert.equal((await abrufen('status')).status,'verbunden')
  await assert.rejects(abrufen('beitreten'),{status:403})
  t.mock.timers.tick(120000)
  await assert.rejects(abrufen('status'),{status:404})
})

test('Nur Eingeladene im Anruf dürfen Einlass gewähren. Die Freigabe ist persönlich, einmalig und auf den Raum begrenzt',async()=>{
  const zugang={key:'test',secret:randomUUID(),url:'ws://127.0.0.1:7880',lokal:true}
  let t=anlegen({fest:true,zeiten:[zeit]})
  const max={id:2,name:'Max'},lea={id:3,name:'Lea'}
  const live={getParticipant:async(raum,id)=>({state:id==='mitglied-2'?2:3})}
  const w=wartebereich(zugang,()=>t,live)
  const r=(wer,aktion,anfrage)=>w.bearbeiten(t.id,wer,{aktion,anfrage})
  const {anfrage}=await r(lea,'anfragen')
  assert.deepEqual((await r(max,'liste')).anfragen,[{anfrage,name:'Lea'}])
  await assert.rejects(r(ich,'zulassen',anfrage),{status:403})
  await assert.rejects(r(lea,'zulassen',anfrage),{status:403})
  await assert.rejects(r(max,'status',anfrage),{status:404})
  const ergebnis=await Promise.allSettled([r(max,'zulassen',anfrage),r(max,'ablehnen',anfrage)])
  assert.deepEqual(ergebnis.map(e=>e.status),['fulfilled','rejected'])
  const {raum}=await r(lea,'status',anfrage)
  assert.deepEqual(raum,{folge:0,schluss:zeit+60*60000})
  const karte=await r(lea,'beitreten',anfrage)
  const daten=JSON.parse(Buffer.from(karte.token.split('.')[1],'base64url'))
  assert.equal(daten.sub,'mitglied-3')
  assert.equal(daten.video.room,'termin-'+t.id+'-0')
  assert.ok(!daten.video.roomAdmin)
  await assert.rejects(r(lea,'beitreten',anfrage),{status:403})
  assert.deepEqual(t.kreis,[1,2])
  t={...t,folge:1}
  await assert.rejects(r(lea,'status',anfrage),{status:404})
  const neu=await r(lea,'anfragen')
  await r(max,'ablehnen',neu.anfrage)
  await assert.rejects(r(lea,'beitreten',neu.anfrage),{status:403})
  t={...t,abgesagt:true}
  await assert.rejects(r(lea,'anfragen'),{status:404})
})

test('Absage und neuer Zeitpunkt schließen den bisherigen Videoraum, eine neue Gästeliste nur den Zugang einzelner',async()=>{
  const zugang={key:'test',secret:randomUUID(),url:'ws://127.0.0.1:7880',lokal:true}
  const t=anlegen({fest:true,zeiten:[zeit],gaeste:[2,3]})
  const raum='termin-'+t.id+'-0'
  let aufrufe=[],fehler
  const w=wartebereich(zugang,()=>t,{
    async deleteRoom(name) {
      aufrufe.push(['schliessen',name])
      if (fehler) throw fehler
    },
    async removeParticipant(name,id){aufrufe.push(['entfernen',name,id])}
  })
  const abgleich=async(befehl,alt=t)=>{
    aufrufe=[]
    await w.abgleichen(alt,terminAendern(alt,{version:alt.version,...befehl},1,Date.now(),{profil:ich,daten:null,mitglieder:leute}))
    return aufrufe
  }
  assert.deepEqual(await abgleich({aktion:'absagen'}),[['schliessen',raum]])
  assert.deepEqual(await abgleich({...festlegen,zeit:zeit+3600000}),[['schliessen',raum]])
  assert.deepEqual(await abgleich({...festlegen,ort:{art:'adresse',wert:'Forum'}}),[['schliessen',raum]])
  assert.deepEqual(await abgleich({...festlegen,gaeste:[2]}),[['entfernen',raum,'mitglied-3']])
  // Vor dem Einlass gibt es noch keinen Raum. Ein leerer Raum darf die Absage nicht verhindern.
  const spaeter=anlegen({fest:true,zeiten:[zeit+86400000]})
  assert.deepEqual(await abgleich({aktion:'absagen'},spaeter),[])
  fehler=Object.assign(new Error(),{code:'not_found'})
  assert.deepEqual(await abgleich({aktion:'absagen'}),[['schliessen',raum]])
})

test('Lokale Einladungen sind privat, doppelte Eingaben erzeugen keinen zweiten Termin',async t=>{
  const dienst=lokalerDienst(':memory:')
  dienst.listen(0,'127.0.0.1')
  await once(dienst,'listening')
  t.after(()=>new Promise(r=>dienst.close(r)))
  const origin='http://127.0.0.1:'+dienst.address().port
  const nutzer=[]
  for (const p of leute) {
    const r=await fetch(origin+'/registrieren',{method:'POST',redirect:'manual',headers:{origin},
      body:registrierung({name:p.name,mail:'test'+p.konto+'@example.org',passwort:randomUUID()})})
    assert.equal(r.status,303)
    const cookie=r.headers.get('set-cookie').split(';')[0]
    nutzer.push((ziel,method='GET',eingabe)=>fetch(origin+ziel,{method,headers:{cookie,origin,
      'X-Mitte-Profil':String(p.konto),'Content-Type':'application/json'},body:JSON.stringify(eingabe)}))
  }
  const [a,b,c]=nutzer
  const befehl={...plan,vorgang:randomUUID()}
  const url='/api/termine'
  const erstellt=await (await a(url,'POST',befehl)).json()
  const pfad=url+'/'+erstellt.id
  assert.equal((await (await a(url,'POST',befehl)).json()).id,erstellt.id)
  const liste=await (await b(url)).json()
  assert.equal(liste.length,1)
  assert.equal(liste[0].teilnehmerMails,undefined)
  assert.deepEqual((await (await b(pfad)).json()).teilnehmerMails,{1:'test1@example.org',2:'test2@example.org'})
  assert.equal((await c(pfad)).status,404)
  assert.deepEqual(await (await c(url)).json(),[])
  assert.equal((await b(pfad,'PUT',festlegen)).status,403)
  assert.equal((await a(pfad,'PUT',festlegen)).status,200)
  assert.equal((await b(pfad+'/kalender.ics')).status,200)
  const mail=await b(pfad+'/vorschau')
  assert.match(await mail.text(),/Zum Videoanruf/)
  assert.match(mail.headers.get('content-security-policy'),/script-src 'none'/)
  assert.equal((await c(pfad+'/vorschau')).status,404)
  assert.equal((await c(pfad+'/kalender.ics')).status,404)
  assert.equal((await c(pfad+'/einlass','POST')).status,404)
  assert.equal((await c('/os/konferenz/'+erstellt.id)).status,404)
  assert.match((await b('/os/konferenz/'+erstellt.id)).headers.get('permissions-policy'),/camera=\(self\)/)
  assert.match((await b('/os/termine')).headers.get('permissions-policy'),/camera=\(\)/)
  assert.ok(!(await (await b('/api/stand')).text()).includes(erstellt.id))
})
