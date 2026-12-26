// Nur lokale Instanzen und erfundene Inhalte. Die Modellantwort ist
// kontrolliert; Git, SQLite, HTTPS, der MCP-Client und der Server sind echt.
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as warten} from 'node:timers/promises'
import {execFileSync} from 'node:child_process'
import {createServer,connect} from 'node:net'
import {once} from 'node:events'
import {katalog} from '../apps/ki/modelle.mjs'
import {basis,hash,original,entwurf,ausschnitte,fremdeFassung} from '../apps/ki/quellen.mjs'
import {arbeitskopie} from '../apps/ki/parallel/arbeitskopie.mjs'
import {protokollPruefen,fortsetzung,nurAuftrag} from '../apps/ki/parallel/codex.mjs'
import {anbieten,aufrufen,beitreten} from '../apps/ki/parallel/mcp.mjs'
import {raeume,standVon,pruefeStand,schluessel} from '../apps/ki/parallel/raum.mjs'
import {mitTeam} from '../apps/ki/parallel/dienst.mjs'

const datei='navigation.js',zeilen=original[datei].split('\n')
const von=zeilen.findIndex(l=>l.includes("punkt('konto-profil','person','Mein Profil')"))+1
const edit=titel=>({datei,von,bis:von,inhalt:zeilen[von-1].replace('Mein Profil',titel)})
const muster=()=>({id:'menue',nummer:16,titel:'Profilbild im Menü',inhalt:'Beschriftung verbessern.'})
const eingabe={id:'menue',ansicht:'menue',art:'entwurf',seite:'aufgabe'}
const erste={id:1,name:'Lea'},zweite={id:2,name:'Kim'}
const ausgabe=wort=>JSON.stringify({art:'aenderung',text:'Entwurf erstellt.',edits:[edit(wort)]})
const bild=async()=>({breitvorher:'a',breitnachher:'b',schmalvorher:'a',schmalnachher:'b'})
const wurzel=()=>mkdtempSync(join(tmpdir(),'mitte-runde-'))
const modell=katalog.find(m=>m.familie==='qwen').id
const modelle={
  auswahl:async online=>katalog.filter(m=>online||m.lokal),
  rufen:async (id,prompt,signal,art)=>({text:art==='kontrolle'?JSON.stringify({art:'geprueft',text:'Keine Einwände.'}):ausgabe('Lokaler Entwurf')})
}

function geraet(t,{codex=async()=>({text:ausgabe('Öffnen'),mcp:true}),probe=bild}={}) {
  const ordner=wurzel()
  const db=new DatabaseSync(join(ordner,'lokal.sqlite'))
  const aufgabe={...muster(),kommentare:[{person:'Kim',inhalt:'Kein Teamkontext'}]}
  const api={db,lesen:()=>({aufgaben:[aufgabe],nachrichten:[{inhalt:'Private Unterhaltung'}]}),
    mitglieder:()=>[erste,zweite].map(m=>({konto:m.id,name:m.name,status:'aktiv'}))}
  const start=()=>mitTeam(api,{konten:new Set([1,2]),ordner,modelle,probe,codex})
  let dienst=start()
  t.after(()=>{dienst.schliessen();db.close()})
  async function post(op,werte={},status=200,profil=erste) {
    const r=await dienst.befehl({aktion:'parallel',op,id:aufgabe.id,...werte},profil,()=>true)
    assert.equal(r.status,status,op+' · '+(r.wert?.fehler??r.status))
    return r.wert
  }
  async function neu() {
    const liste=await post('liste')
    return (await post('neu',{name:'Lea',ansicht:'menue',stand:liste.stand})).platz
  }
  function platz(id,profil=erste) {
    const befehl=(op,mehr={},status=200)=>post(op,{platz:id,...mehr},status,profil)
    const privat=(aktion,werte={},status)=>befehl('privat',{befehl:{...eingabe,aktion,modell:'astra',...werte}},status)
    const stand=()=>privat('stand')
    const fertig=async()=>{
      for(let j=0;j<90;j++) {
        const s=await stand()
        if(!s.lauf) return s
        await warten(20)
      }
      assert.fail('Lauf blieb offen.')
    }
    const starten=async (wunsch,version=0,art='entwurf')=>{
      const z={version,wunsch,art,modell:art==='kontrolle'?'neon':'astra'}
      const q=await privat('vorbereiten',z)
      return privat('start',{...z,freigabe:q.freigabe})
    }
    const teilen=(s,titel)=>befehl('teilen',{version:s.version,titel,kennung:s.entwurf.kennung})
    return {id,befehl,privat,stand,fertig,starten,teilen,ordner:join(ordner,'parallel',id)}
  }
  return {post,neu,platz,aufgabe,db,
    async neustart(){dienst.schliessen();await warten(30);dienst=start();await dienst.starten()}}
}

test('Zwei eigene Geräte arbeiten gleichzeitig. Nur ausdrücklich geteilte Stände verlassen die privaten Arbeitskopien.',async t=>{
  const start=Promise.withResolvers(),gesehen=[]
  const codex=async({prompt,ordner,sitzung})=>{
    gesehen.push({ordner,sitzung})
    await start.promise
    return {text:ausgabe(prompt.includes('Nur für Robin')?'Profil öffnen':'Zum Profil'),mcp:true,
      thread:{konto:'testkonto',id:'privat-im-thread'}}
  }
  const a=geraet(t,{codex}),b=geraet(t,{codex})
  const host=a.platz(await a.neu())
  const {einladung}=await host.befehl('einladen',{name:'Robin'})
  const gast=b.platz((await b.post('beitreten',{einladung})).platz)
  await b.post('beitreten',{einladung},403)
  const u=await gast.befehl('stand')
  assert.equal(u.mitglieder.length,2)
  assert.equal(u.leitung,false)
  assert.doesNotMatch(JSON.stringify(u),/Kein Teamkontext|Private Unterhaltung|ticket|zugang|sitzung/)
  await gast.befehl('einladen',{name:'Dritte Person'},403)
  await gast.befehl('stand',{platz:host.id},403)
  await gast.befehl('stand',{autor:host.id},400)
  const gleichzeitig=await Promise.all([host.starten('Nur für Lea'),gast.starten('Nur für Robin')])
  assert.ok(gleichzeitig.every(z=>z.lauf))
  assert.equal(gesehen.length,2)
  assert.notEqual(gesehen[0].ordner,gesehen[1].ordner)
  assert.equal((await gast.befehl('stand')).fassungen.length,0)
  start.resolve()
  const [s,r]=await Promise.all([host.fertig(),gast.fertig()])
  assert.ok(s.fortsetzbar && r.fortsetzbar)
  assert.ok(!JSON.stringify(s).includes('privat-im-thread'))
  assert.notEqual(s.entwurf.kennung,r.entwurf.kennung)
  assert.ok(!r.entwurf.patch.includes('Zum Profil'))
  const x=await host.teilen(s,'A'),y=await gast.teilen(r,'B')
  const wiederholung=await gast.teilen(r,'B')
  assert.equal(y.id,wiederholung.id)
  assert.equal(x.autor,host.id)
  assert.equal(y.autor,gast.id)
  const neu=await host.befehl('stand')
  assert.equal(neu.fassungen.length,2)
  assert.doesNotMatch(JSON.stringify(neu),/Nur für|privat-im-thread|testkonto|navigation.js/)
  await gast.privat('bestaetigen',{kennung:y.kennung,version:r.version},403)
  await gast.privat('vorbereiten',{art:'kontrolle',modell:'neon',version:r.version},403)
  await host.befehl('ansehen',{ziel:y.id,kennung:x.kennung},409)
  const probe=await host.befehl('ansehen',{ziel:y.id,kennung:y.kennung})
  assert.equal(probe.patch,r.entwurf.patch)
  await host.befehl('uebernehmen',{ziel:y.id,kennung:y.kennung,version:s.version})
  const geholt=await host.stand()
  assert.equal(geholt.fortsetzbar,false)
  assert.equal(geholt.frueher[0].kennung,x.kennung)
  assert.equal(geholt.entwurf.kennung,y.kennung)
  await host.privat('bestaetigen',{version:geholt.version,kennung:y.kennung},409)
  await host.starten('',geholt.version,'kontrolle')
  const geprueft=await host.fertig()
  const bestaetigt=await host.privat('bestaetigen',{version:geprueft.version,kennung:y.kennung})
  const aus=await host.privat('export',{version:bestaetigt.version,kennung:y.kennung})
  assert.equal(aus.patch,r.entwurf.patch)
  assert.equal((await gast.befehl('stand')).wahl.id,y.id)
  assert.notEqual(await a.neu(),host.id)
  await a.neustart()
  await b.neustart()
  assert.equal((await gast.befehl('stand')).wahl.id,y.id)
  assert.equal((await gast.stand()).entwurf.kennung,y.kennung)
  await host.befehl('widerrufen',{ziel:gast.id})
  await gast.befehl('stand',{},403)
  await gast.befehl('ansehen',{ziel:x.id,kennung:x.kennung},403)
})

test('Das lokale Zweitprofil darf nicht auf Codex, Abos und private Entwürfe der Leitung zugreifen',async t=>{
  const a=geraet(t)
  const host=a.platz(await a.neu())
  await host.befehl('zweitprofil')
  const g=(await a.post('liste',{},200,zweite)).liste[0]
  const gast=a.platz(g.id,zweite)
  await a.post('stand',{platz:host.id},403,zweite)
  await a.post('stand',{platz:g.id},403,erste)
  assert.ok((await gast.privat('modelle')).every(m=>m.lokal))
  await gast.privat('vorbereiten',{version:0},403)
  await gast.privat('start',{version:0,modell:'neon'},403)
  await gast.privat('start',{version:0,modell})
  const s=await gast.fertig()
  assert.equal(s.entwurf.wer,'Kim')
  assert.equal((await host.stand()).entwurf,undefined)
  await host.befehl('widerrufen',{ziel:gast.id})
  await gast.befehl('stand',{},403)
})

test('Abbruch ist privat. Fortsetzen nutzt denselben eigenen Thread, nie einen fremden.',async t=>{
  const start=Promise.withResolvers(), gesehen=[]
  const codex=async({sitzung,prompt,signal})=>{
    gesehen.push(sitzung?.id??'erster')
    if(prompt.includes('Unterbrechen')) return new Promise((ok,nein)=>signal.addEventListener('abort',()=>nein(signal.reason),{once:true}))
    await start.promise
    return {text:ausgabe(sitzung?'Zum Profil':'Profil anzeigen'),thread:{id:'eigen',konto:'lokal'},mcp:true,fortgesetzt:!!sitzung}
  }
  const a=geraet(t,{codex}),b=geraet(t,{codex})
  const x=a.platz(await a.neu()),{einladung}=await x.befehl('einladen',{name:'Robin'})
  const y=b.platz((await b.post('beitreten',{einladung})).platz)
  const [s,r]=await Promise.all([x.starten('Unterbrechen'),y.starten('Erster Auftrag')])
  await y.privat('stoppen',{kennung:s.lauf.nr,version:r.version},409)
  await x.privat('stoppen',{kennung:s.lauf.nr})
  assert.ok((await y.stand()).lauf)
  start.resolve()
  const f=await y.fertig()
  await b.neustart()
  await y.starten('Jetzt kürzer',f.version)
  const v=await y.fertig()
  assert.equal(v.entwurf.nummer,2)
  assert.deepEqual(gesehen,['erster','erster','eigen'])
  assert.match((await x.stand()).fehler,/Angehalten/)
})

test('MCP bleibt auf eine Aufgabe beschränkt. Keine alten oder anders zugeordneten Patches.',async t=>{
  const db=new DatabaseSync(':memory:')
  const a=muster(),b={...muster(),id:'anderes'}
  const r=raeume(db,()=>({aufgaben:[a,b]}))
  const host=r.eroeffnen(a.id,'Lea','menue',standVon(a))
  const fremd=r.eroeffnen(b.id,'Kai','menue',standVon(b))
  const n=await anbieten(wurzel(),r)
  t.after(()=>{n.schliessen();db.close()})
  const ein=r.einladen(host,'Robin')
  const v=await beitreten(n.einladung(ein.ticket))
  await assert.rejects(beitreten(n.einladung(ein.ticket)),/Zugriff/)
  const alt=await aufrufen(v,'aufgabe_lesen')
  const {auswahl}=ausschnitte('menue','Profil',original)
  const e=entwurf(original,[edit('Neu')],auswahl)
  const paket={stand:alt.stand,basis,familien:['openai'],titel:'Alternative',kennung:e.kennung,patch:e.patch,von:null}
  const x=r.aufruf(fremd,'fassung_teilen',{...paket,stand:standVon(b)})
  await assert.rejects(aufrufen(v,'fassung_lesen',{id:x.id}))
  await assert.rejects(aufrufen(v,'fassung_teilen',{...paket,von:x.id}))
  await assert.rejects(aufrufen(v,'fassung_teilen',{...paket,autor:fremd}))
  await assert.rejects(aufrufen(v,'fassung_teilen',{...paket,basis:hash('alt')}))
  await assert.rejects(aufrufen(v,'fassung_teilen',{...paket,kennung:hash('anderer Inhalt')}))
  assert.throws(()=>pruefeStand({...alt,aufgabe:b}))
  const schlecht=e.patch.replaceAll('navigation.js','../name.js')
  assert.throws(()=>fremdeFassung(schlecht))
  await assert.rejects(aufrufen(v,'fassung_teilen',{...paket,patch:schlecht,kennung:hash(basis+schlecht)}))
  assert.equal((await aufrufen(v,'aufgabe_lesen')).fassungen.length,0)
  const y=await aufrufen(v,'fassung_teilen',paket)
  assert.equal(y.autor,v.id)
  a.inhalt='Anderer Stand'
  await assert.rejects(aufrufen(v,'aufgabe_lesen'))
})

test('Vorhandene Arbeitskopien werden nicht überschrieben; keine Remotes oder fremden Git-Indizes',()=>{
  const dir=wurzel(),kopie=arbeitskopie(dir)
  assert.equal(execFileSync('git',['remote'],{cwd:kopie,encoding:'utf8'}),'')
  const {auswahl}=ausschnitte('menue','Profil',original)
  const {neu}=entwurf(original,[edit('Änderung')],auswahl)
  const anders=arbeitskopie(dir,neu)
  assert.notEqual(kopie,anders)
  assert.equal(execFileSync('git',['diff','--name-only'],{cwd:anders,encoding:'utf8'}).trim(),'apps/web/navigation.js')
  const pfad=join(anders,'apps/web/navigation.js')
  writeFileSync(pfad,'Lokale Bearbeitung')
  assert.throws(()=>arbeitskopie(dir,neu),/unangetastet/)
  assert.equal(readFileSync(pfad,'utf8'),'Lokale Bearbeitung')
  assert.equal(readFileSync(join(kopie,'apps/web/navigation.js'),'utf8'),original[datei])
})

test('Codex muss das angeforderte Modell und den privaten Read-only-Kontext bestätigen',()=>{
  const ort=process.cwd(),modell='gpt-6.3-astra'
  const info={model:modell,modelProvider:'openai',thread:{id:'eigen'},cwd:ort,approvalPolicy:'on-request',approvalsReviewer:'user',
    sandbox:{type:'readOnly',networkAccess:false}}
  protokollPruefen(info,{modell,ort,sitzung:'eigen'})
  for(const a of [{model:'ersatz'},{approvalPolicy:'never'},{modelProvider:'proxy'},{thread:{id:'fremd'}},
    {sandbox:{type:'readOnly',networkAccess:true}},{sandbox:{type:'workspaceWrite',networkAccess:false}}])
    assert.throws(()=>protokollPruefen({...info,...a},{modell,ort,sitzung:'eigen'}))
})

test('Lokaler Tunnel mit abweichendem Port, Einmalcode, Zertifikatsbindung und Wiederholung nach Verbindungsabbruch',async t=>{
  const db=new DatabaseSync(':memory:'),a=muster()
  const raum=raeume(db,()=>({aufgaben:[a]}))
  const leitung=raum.eroeffnen(a.id,'Lea','menue',standVon(a))
  const host=await anbieten(wurzel(),raum)
  const andere=await anbieten(wurzel(),raum)
  const weiter=createServer(eingang=>{
    const ziel=connect(host.port,'127.0.0.1')
    ziel.on('error',()=>eingang.destroy())
    eingang.on('error',()=>ziel.destroy())
    eingang.pipe(ziel).pipe(eingang)
  })
  weiter.listen(0,'127.0.0.1')
  await once(weiter,'listening')
  t.after(()=>{weiter.close();andere.schliessen();host.schliessen();db.close()})
  const e=raum.einladen(leitung,'Robin')
  const ticket=host.einladung(e.ticket),zugang=schluessel()
  assert.throws(()=>raum.beitreten(e.ticket,schluessel(),hash('alt')),/Andere Basis/)
  await assert.rejects(beitreten(ticket,{tunnel:andere.port,zugang}))
  const tunnel=weiter.address().port
  const erste=await beitreten(ticket,{tunnel,zugang})
  const nochmal=await beitreten(ticket,{tunnel,zugang})
  assert.equal(erste.id,nochmal.id)
  assert.equal((await aufrufen(nochmal,'aufgabe_lesen')).ich,e.id)
  await assert.rejects(beitreten(ticket,{tunnel}),/Zugriff/)
  raum.widerrufen(leitung,e.id)
  await assert.rejects(beitreten(ticket,{tunnel,zugang}),/Zugriff/)
  await assert.rejects(aufrufen(erste,'aufgabe_lesen'),/Zugriff/)
})

test('Eine außerhalb von MITTE fortgesetzte Sitzung liefert keinen ungeprüften Kontext',()=>{
  const eigen={id:'eigener Thread',turn:'eine geprüfte Fassung'}
  const thread={id:eigen.id,turns:[{id:eigen.turn,status:'completed'}]}
  fortsetzung(thread,eigen)
  assert.throws(()=>fortsetzung({...thread,id:'andere Sitzung'},eigen),/außerhalb/)
  assert.throws(()=>fortsetzung({...thread,turns:[...thread.turns,{id:'neu',status:'completed'}]},eigen),/außerhalb/)
  assert.throws(()=>fortsetzung({...thread,turns:[{id:eigen.turn,status:'interrupted'}]},eigen),/außerhalb/)
  assert.throws(()=>fortsetzung({id:eigen.id},eigen),/außerhalb/)
})

test('Modellfamilien der Elternfassung können bei einem Folgeentwurf nicht entfernt werden',()=>{
  const db=new DatabaseSync(':memory:'),a=muster(),r=raeume(db,()=>({aufgaben:[a]}))
  try {
    const besitzer=r.eroeffnen(a.id,'Lea','menue',standVon(a))
    const b=r.einladen(besitzer,'Robin',true).id
    const paket=wort=>{
      const e=entwurf(original,[edit(wort)],ausschnitte('menue','Profil',original).auswahl)
      return {patch:e.patch,kennung:e.kennung,basis,stand:standVon(a),titel:wort}
    }
    const f=r.aufruf(besitzer,'fassung_teilen',{...paket('A'),familien:['openai'],von:null})
    const kind={...paket('B'),von:f.id}
    assert.throws(()=>r.aufruf(b,'fassung_teilen',{...kind,familien:['qwen']}),/Autorenfamilien/)
    const neu=r.aufruf(b,'fassung_teilen',{...kind,familien:['qwen','openai']})
    assert.equal(neu.von,f.id)
  } finally {db.close()}
})

test('Eine neue Runde öffnet nie heimlich die bisherigen Freigaben',async t=>{
  const a=geraet(t)
  const eins=a.platz(await a.neu())
  await eins.befehl('zweitprofil')
  await eins.befehl('einladen',{name:'Robin'})
  const zwei=a.platz(await a.neu())
  const alt=await eins.befehl('stand'),frisch=await zwei.befehl('stand')
  assert.notEqual(alt.raum,frisch.raum)
  assert.notEqual(alt.runde,frisch.runde)
  assert.equal(alt.mitglieder.length,2)
  assert.equal(alt.einladungen.length,1)
  assert.equal(frisch.mitglieder.length,1)
  assert.equal(frisch.einladungen.length,0)
  assert.equal((await a.post('liste',{},200,zweite)).liste.length,1)
})

test('Nach Wiederherstellung von A ist A und nicht zuletzt geteiltes B Vorgänger von C',async t=>{
  const antworten=['A','B','C']
  const a=geraet(t,{codex:async()=>({text:ausgabe(antworten.shift())})})
  const host=a.platz(await a.neu())
  await host.starten('Erste Beschriftung')
  const s=await host.fertig()
  const x=await host.teilen(s,'A')
  await host.starten('Anderer Name',s.version)
  const b=await host.fertig()
  const y=await host.teilen(b,'B')
  assert.equal(y.von,x.id)
  const alt=await host.privat('wiederherstellen',{version:b.version,kennung:x.kennung})
  await host.starten('Neuer Versuch von A aus',alt.version)
  const neu=await host.fertig()
  const z=await host.teilen(neu,'C')
  assert.equal(z.von,x.id)
  assert.notEqual(z.von,y.id)
})

test('Abschluss während einer Bildprobe lässt die private Fassung unberührt',async t=>{
  const a=geraet(t)
  const start=Promise.withResolvers(),frei=Promise.withResolvers()
  let block=false
  const b=geraet(t,{probe:async()=>{if(block){start.resolve();await frei.promise}return bild()}})
  const host=a.platz(await a.neu()),{einladung}=await host.befehl('einladen',{name:'Robin'})
  const gast=b.platz((await b.post('beitreten',{einladung})).platz)
  await host.starten('Eine Änderung')
  const x=await host.fertig(),f=await host.teilen(x,'Erster Entwurf')
  await host.starten('',x.version,'kontrolle')
  const qa=await host.fertig()
  await gast.privat('start',{modell,version:0})
  const v=await gast.fertig()
  block=true
  const wartenAufGast=gast.befehl('uebernehmen',{kennung:f.kennung,ziel:f.id,version:v.version},409)
  await start.promise
  await host.privat('bestaetigen',{kennung:x.entwurf.kennung,version:qa.version,grund:'Erfüllt die Aufgabe.'})
  frei.resolve()
  await wartenAufGast
  const ende=await gast.stand()
  assert.equal(ende.entwurf.kennung,v.entwurf.kennung)
  assert.equal(ende.runde.wahl.grund,'Erfüllt die Aufgabe.')
})

test('Bei einer Portkollision startet nur der Raumdienst auf einem freien Anschluss',async t=>{
  const ordner=wurzel(),db=new DatabaseSync(':memory:'),a=muster()
  const r=raeume(db,()=>({aufgaben:[a]}))
  const leitung=r.eroeffnen(a.id,'Lea','menue',standVon(a))
  const s=await anbieten(ordner,r)
  const port=s.port
  s.schliessen()
  const besetzt=createServer()
  besetzt.listen(port,'127.0.0.1')
  await once(besetzt,'listening')
  t.after(()=>{besetzt.close();db.close()})
  const neu=await anbieten(ordner,r)
  t.after(()=>neu.schliessen())
  assert.notEqual(neu.port,port)
  assert.equal(neu.vorher,port)
  const e=r.einladen(leitung,'Robin')
  const gast=await beitreten(neu.einladung(e.ticket))
  assert.equal((await aufrufen(gast,'aufgabe_lesen')).ich,e.id)
})

test('MCP-Namen mit Punkt bleiben ganze TOML-Schlüssel, fremde Befehle werden nicht übernommen',()=>{
  const text=nurAuftrag([{name:'mail.privat',command:'bitte-nicht-starten',enabled:true},
    {name:'anderer',enabled:true},{name:'aus',enabled:false}])
  assert.equal(text,'mcp_servers={"mail.privat"={enabled=false},"anderer"={enabled=false}}')
  assert.throws(()=>nurAuftrag([{name:'mitte_auftrag',enabled:true}]))
  assert.throws(()=>nurAuftrag([{name:'falsch"=true',enabled:true}]))
})

test('Ältere Raumdatenbank: Der überholte Index sperrt keine zweite Runde und alle vorhandenen Rechte bleiben erhalten',()=>{
  const db=new DatabaseSync(':memory:'),a=muster(),lesen=()=>({aufgaben:[a]})
  try {
    const alt=raeume(db,lesen)
    const inhaber=alt.eroeffnen(a.id,'Lea','menue',standVon(a))
    const gast=alt.einladen(inhaber,'Lena',true)
    const einladung=alt.einladen(inhaber,'Ben')
    db.exec('CREATE UNIQUE INDEX ki_offene_runde ON ki_raum(aufgabe,stand,basis,ansicht) WHERE wahl IS NULL')
    const neu=raeume(db,lesen)
    const zweite=neu.eroeffnen(a.id,'Jan','menue',standVon(a))
    const erster=neu.aufruf(gast.id,'aufgabe_lesen',{})
    const anderer=neu.aufruf(zweite,'aufgabe_lesen',{})
    assert.notEqual(erster.raum,anderer.raum)
    assert.equal(erster.mitglieder.length,2)
    assert.equal(anderer.mitglieder.length,1)
    assert.equal(neu.beitreten(einladung.ticket,schluessel(),basis).raum,erster.raum)
  } finally {db.close()}
})

test('Identischer Inhalt ist keine Abstammung: A → B, zurück zu A, B neu erstellt → C',async t=>{
  const ziele=['A','Lokaler Entwurf','C']
  const a=geraet(t,{codex:async()=>({text:ausgabe(ziele.shift())})})
  const host=a.platz(await a.neu())
  await host.starten('Erste Fassung')
  const sa=await host.fertig()
  const x=await host.teilen(sa,'A')
  await host.privat('start',{version:sa.version,wunsch:'Andere Familie',modell})
  const sb=await host.fertig()
  const y=await host.teilen(sb,'B')
  assert.deepEqual(y.familien,['openai','qwen'])
  const alt=await host.privat('wiederherstellen',{version:sb.version,kennung:x.kennung})
  await host.starten('Gleiche Beschriftung mit Codex',alt.version)
  const eb=await host.fertig()
  assert.equal(eb.entwurf.kennung,y.kennung)
  assert.ok(!eb.entwurf.geteilt)
  assert.deepEqual(eb.entwurf.familien,['openai'])
  await host.starten('Danach C',eb.version)
  const z=await host.teilen(await host.fertig(),'C')
  assert.equal(z.von,x.id)
  assert.deepEqual(z.familien,['openai'])
})

test('Ein privater Vorabstand mit mehrdeutigem Vorgänger wird nicht als neue Wurzel geteilt',async t=>{
  const a=geraet(t)
  const host=a.platz(await a.neu())
  await host.starten('Erste Beschriftung')
  const s=await host.fertig()
  const x=await host.teilen(s,'A')
  await host.privat('start',{version:s.version,wunsch:'Andere Familie',modell})
  const b=await host.fertig()
  // Ausschließlich die eigene Testdatenbank in das alte Format versetzen.
  const alt=new DatabaseSync(join(host.ordner,'privat.sqlite'))
  try {
    alt.prepare("UPDATE ki_arbeit SET inhalt=json_set(inhalt,'$.entwurf.vorgaenger',json_array(?)) WHERE schluessel=?")
      .run(x.kennung,'aufgabe:menue')
  } finally {alt.close()}
  await a.neustart()
  await host.befehl('teilen',{version:b.version,kennung:b.entwurf.kennung,titel:'B'},409)
  const u=await host.befehl('stand')
  assert.equal(u.fassungen.length,1)
  await host.befehl('uebernehmen',{version:b.version,ziel:x.id,kennung:x.kennung})
  const neu=await host.stand()
  assert.equal(neu.entwurf.quelle,x.id)
  assert.equal(neu.frueher[0].kennung,b.entwurf.kennung)
})
