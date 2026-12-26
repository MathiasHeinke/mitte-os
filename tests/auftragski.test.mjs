// Ohne externe Konten: kontrollierte Modellantworten für die Zustands-,
// Fehler- und Berechtigungsfälle. Die echte Bildprobe läuft im Browser-Test.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as warten} from 'node:timers/promises'
import {werkbank} from '../apps/ki/werkbank.mjs'
import {Hinweis,katalog,prozess,codexProtokoll} from '../apps/ki/modelle.mjs'
import {ansichten,ausschnitte,auswerten,basis,entwurf,original,rekonstruktion} from '../apps/ki/quellen.mjs'
import {vorbereiten} from '../apps/ki/auftrag.mjs'
import {zeichnen} from '../apps/ki/ansicht.mjs'

const profil={id:1,name:'Lea'},gast={id:2,name:'Kim'}
const lokal=katalog.find(e=>e.familie==='qwen').id
const ziel={seite:'aufgabe',id:'hilfe',art:'entwurf',ansicht:'aufgabe',modell:lokal}
const zeile=original['arbeit.js'].split('\n').findIndex(l=>l.includes('Hier wird Unterstützung gesucht'))+1
const edit=(inhalt='Wie du mithelfen kannst')=>({datei:'arbeit.js',von:zeile,bis:zeile,
  inhalt:original['arbeit.js'].split('\n')[zeile-1].replace('Hier wird Unterstützung gesucht',inhalt)})
const antwort=(art,text,edits=[])=>({text:JSON.stringify({art,text,edits})})
const aenderung=()=>antwort('aenderung','Überschrift geändert.',[edit()])
const aufgabe=()=>({id:'hilfe',nummer:27,titel:'Hilfe in der Aufgabe',inhalt:'Hilfeangabe persönlicher formulieren.',
  person:'Privatname',kommentare:[{person:'Geheimname',inhalt:'Anmerkung mit bild:0123456789abcdef'}]})

function umgebung(t,{antworten=[],darstellen}={}) {
  const db=new DatabaseSync(':memory:')
  const daten={aufgaben:[aufgabe()],nachrichten:[{inhalt:'Vertraulicher Brief'}],konten:[{mail:'intern@lokal.invalid'}]}
  const aufrufe=[]
  const api={db,lesen:()=>daten,mitglieder:()=>[profil,gast].map(p=>({konto:p.id,status:'aktiv',name:p.name}))}
  const optionen={konten:new Set([1,2]),modelle:{
    auswahl:async online=>katalog.filter(m=>online||m.lokal),
    async rufen(modell,prompt,signal,art) {
      aufrufe.push({modell,prompt,signal,art})
      const f=antworten.shift()
      if(!f) throw Error('Unerwarteter Modellaufruf')
      return f(signal)
    }
  },probe:darstellen??(async()=>({breitvorher:'a',breitnachher:'b',schmalvorher:'a',schmalnachher:'b'}))}
  let w=werkbank(api,optionen)
  t.after(()=>{w.schliessen();db.close()})
  async function post(aktion,mehr={},status=200,person=profil,gueltig=()=>true) {
    const r=await w.befehl({...ziel,aktion,...mehr},person,gueltig)
    assert.equal(r.status,status,aktion+' · '+(r.wert?.fehler??r.status))
    return r.wert
  }
  async function fertig(mehr={},person=profil) {
    for(let i=0;i<200;i++){
      const s=await post('stand',mehr,200,person)
      if(!s.lauf) return s
      await warten(15)
    }
    assert.fail('Lauf blieb offen')
  }
  return {post,fertig,aufrufe,daten,neu(){w.schliessen();w=werkbank(api,optionen)}}
}

test('Nur der Eintrag: keine Konten, privaten Nachrichten, Anhänge oder ungewählten Kommentare',()=>{
  const daten={aufgaben:[aufgabe()],nachrichten:[{inhalt:'Vertraulich'}],konten:[{mail:'geheim@ort.invalid'}]}
  const q={...ziel,art:'frage',wunsch:'Was ist das Ziel?'}
  const teil=vorbereiten(daten,q,profil,{version:0})
  assert.match(teil.prompt,/persönlicher/)
  assert.doesNotMatch(teil.prompt,/Privatname|Anmerkung|Vertraulich|geheim@|DATEI/)
  const mit=vorbereiten(daten,{...q,beitraege:true},profil,{version:0})
  assert.match(mit.prompt,/Anmerkung mit \[Anhang\]/)
  assert.doesNotMatch(mit.prompt,/Geheimname|0123456789abcdef/)
  assert.notEqual(mit.kennung,teil.kennung)
  assert.ok(vorbereiten(daten,{...q,wunsch:'Passwort: vergessen'},profil,{version:0}).prompt)
  assert.throws(()=>vorbereiten(daten,{...q,wunsch:'Passwort: testwert1234'},profil,{version:0}),/Zugangsschlüssel/)
})

test('KI-Fragen lesen den sichtbaren Artikel, das Projekt, Feedback oder den Beschluss, nicht die Nachbarseite',()=>{
  const daten={projekte:[{id:'p',phase:1,titel:'Plan',ziel:'Papier sparen'}],feedback:[{id:'f',titel:'Fehler',inhalt:'Drucker',kommentare:[]}],
    dokumente:[{id:'a',fassungen:[{titel:'Veraltet',inhalt:'alt'},{titel:'Aktuell',inhalt:'Fassung zwei'}]}],
    fragen:[{id:'b',titel:'Sollen wir?',grund:'Einwand',beitraege:[],verlauf:[{ergebnis:'Ja',grund:'Weil es hilft'}]}]}
  for(const [seite,id,text] of [['wissen','a','Fassung zwei'],['projekt','p','Papier sparen'],['entscheidung','b','Weil es hilft'],
    ['frage','b','Einwand'],['feedback','f','Drucker']]){
    const q=vorbereiten(daten,{seite,id,art:'frage',modell:lokal,wunsch:'Was steht hier?'},profil,{version:0})
    assert.ok(q.prompt.includes(text))
    assert.ok(!q.prompt.includes('Veraltet'))
  }
})

test('Einmalige Versandbestätigung bindet Profil, Version, Kontext und Modell; nie Fallback',async t=>{
  const {post,aufrufe,fertig}=umgebung(t,{antworten:[()=>{throw new Hinweis('Kontingent erschöpft.')} ]})
  const q={modell:'astra',version:0,wunsch:'Prägnanter'}
  await post('start',q,409)
  const {freigabe}=await post('vorbereiten',q)
  for(const mehr of [{wunsch:'Andere Frage'},{modell:'sol'},{beitraege:true}]) await post('start',{...q,freigabe,...mehr},409)
  await post('start',{...q,freigabe,apiKey:'wert'},400)
  await post('start',{...q,freigabe},401,profil,()=>false)
  await post('start',{...q,freigabe},403,gast)
  assert.equal(aufrufe.length,0)
  await post('start',{...q,freigabe})
  await post('start',{...q,freigabe},409)
  const s=await fertig()
  assert.match(s.fehler,/Kontingent/)
  assert.equal(s.anzahl,1)
  assert.deepEqual(aufrufe.map(a=>a.modell),['astra'])
  await post('start',{...q,freigabe,version:s.version},409)
})

test('Einwand, Korrektur, unabhängige Prüfung und menschliche Übergabe gehören zur gleichen Fassung',async t=>{
  const {post,aufrufe,fertig}=umgebung(t,{antworten:[()=>antwort('einwand','Was ist der Nutzen?'),aenderung,
    ()=>antwort('geprueft','Passt zur Aufgabe.'),()=>antwort('aenderung','Noch kürzer.',[edit('Mithelfen')])]})
  await post('start',{version:0})
  let s=await fertig()
  assert.equal(s.antwort.art,'einwand')
  assert.equal(s.entwurf,undefined)
  await post('start',{version:s.version},400)
  await post('start',{version:s.version,wunsch:'Klarheit schaffen'})
  s=await fertig()
  assert.equal(s.entwurf.nummer,1)
  assert.match(aufrufe[1].prompt,/Was ist der Nutzen/)
  const erste=s.entwurf.kennung
  const bezug={version:s.version,kennung:erste}
  await post('export',bezug,409)
  await post('bestaetigen',bezug,409)
  await post('vorbereiten',{...bezug,art:'kontrolle',modell:katalog[1].id},400)
  const pruefen={art:'kontrolle',modell:'neon',version:s.version}
  const q=await post('vorbereiten',pruefen)
  assert.match(q.prompt,/Wie du mithelfen kannst/)
  assert.doesNotMatch(q.prompt,/Was ist der Nutzen/)
  await post('start',{...pruefen,freigabe:q.freigabe})
  s=await fertig()
  assert.equal(s.pruefung.art,'geprueft')
  await post('bestaetigen',{version:s.version,kennung:'anderer-stand'},403)
  await post('export',{version:s.version,kennung:erste},409)
  s=await post('bestaetigen',{version:s.version,kennung:erste})
  assert.equal((await post('export',{version:s.version,kennung:erste})).patch,s.entwurf.patch)
  await post('start',{version:s.version,wunsch:'Noch kürzer, bitte.'})
  s=await fertig()
  assert.equal(s.entwurf.nummer,2)
  assert.match(s.entwurf.patch,/\+.*Mithelfen/)
  assert.equal(s.pruefung,null)
  assert.equal(s.bestaetigt,null)
  assert.ok(!s.entwurf.patch.includes('Wie du mithelfen kannst'))
  assert.match(aufrufe[3].prompt,/Wie du mithelfen kannst/)
  s=await post('wiederherstellen',{version:s.version,kennung:erste})
  assert.equal(s.entwurf.kennung,erste)
  assert.equal(s.bestaetigt,null)
  await post('export',{version:s.version,kennung:erste},409)
})

test('Konflikt zwischen zwei Personen, Rückgabe und Widerruf geben nie fremde Abos frei',async t=>{
  const {post,aufrufe,fertig}=umgebung(t,{antworten:[aenderung]})
  assert.equal((await post('stand',{},200,gast)).gesperrt,true)
  await post('stand',{},401,{id:5,name:'Fremd'})
  let s=await post('teilen',{version:0,ziel:2})
  assert.ok((await post('modelle',{},200,gast)).every(m=>m.lokal))
  await post('uebernehmen',{version:s.version},403,gast)
  s=await post('uebergeben',{version:s.version})
  const v=s.version
  s=await post('uebernehmen',{version:v},200,gast)
  await post('zurueckholen',{version:v},409)
  await post('start',{version:s.version},403)
  await post('vorbereiten',{version:s.version,modell:'neon'},403,gast)
  await post('start',{version:s.version},200,gast)
  s=await fertig({},gast)
  assert.equal(s.entwurf.wer,gast.name)
  const kennung=s.entwurf.kennung
  await post('bestaetigen',{version:s.version,kennung},403,gast)
  s=await post('uebergeben',{version:s.version},200,gast)
  s=await post('uebernehmen',{version:s.version})
  s=await post('widerrufen',{version:s.version})
  assert.equal(s.amZug,true)
  await post('bilder',{kennung},403,gast)
  assert.equal((await post('stand',{},200,gast)).gesperrt,true)
  assert.equal(aufrufe.length,1)
})

test('Stop verwirft auch verspätete Ergebnisse; ein Limit muss bewusst erhöht werden',async t=>{
  const {post,aufrufe}=umgebung(t,{antworten:[signal=>new Promise(ok=>signal.addEventListener('abort',()=>ok(aenderung()),{once:true}))]})
  let s=await post('limit',{version:0,limit:1})
  s=await post('start',{version:s.version})
  await post('start',{version:s.version},409)
  s=await post('stoppen',{version:s.version})
  assert.equal(aufrufe[0].signal.aborted,true)
  assert.equal(s.lauf,null)
  assert.match(s.fehler,/Angehalten/)
  assert.ok(!s.entwurf)
  await post('start',{version:s.version},409)
  assert.equal(aufrufe.length,1)
})

test('Neustart ohne automatischen zweiten Aufruf; keine Übernahme nach Sitzungsende oder Kommentaränderung',async t=>{
  let fertigstellen
  const spaeter=()=>new Promise(ok=>{fertigstellen=()=>ok(aenderung())})
  const {post,daten,aufrufe,neu,fertig}=umgebung(t,{antworten:[spaeter,spaeter,spaeter]})
  await post('start',{version:0})
  neu()
  fertigstellen()
  let s=await fertig()
  assert.match(s.fehler,/beendet/)
  assert.equal(aufrufe.length,1)
  let aktiv=true
  await post('start',{version:s.version},200,profil,()=>aktiv)
  aktiv=false
  fertigstellen()
  s=await fertig()
  assert.match(s.fehler,/Sitzung/)
  await post('start',{version:s.version,beitraege:true})
  daten.aufgaben[0].kommentare[0].inhalt='Geändert'
  fertigstellen()
  s=await fertig()
  assert.equal(s.veraltet,true)
  assert.ok(!s.entwurf)
  await post('start',{version:s.version},409)
})

test('Nur freigegebene Zeilen, gültige Syntax und reversibler Patch; alle Hunks bleiben lesbar',()=>{
  const q=ausschnitte('aufgabe','Hilfe',original)
  const e=entwurf(original,[edit()],q.auswahl)
  assert.deepEqual(rekonstruktion(e),e.neu)
  assert.ok(e.kennung!==basis)
  const neu=ausschnitte('aufgabe','Etwas anderes',e.neu,e.patch)
  assert.ok(neu.auswahl['arbeit.js'].has(zeile))
  assert.throws(()=>entwurf(original,[edit(),edit()],q.auswahl),/Überlappende/)
  assert.throws(()=>entwurf(original,[{...edit(),von:1,bis:1}],{}),/außerhalb/)
  assert.throws(()=>entwurf(original,[{...edit(),inhalt:'${(}'}],q.auswahl),/Syntaxfehler/)
  const css=Array.from(q.auswahl['gestaltung.css'])[0]
  assert.throws(()=>entwurf(original,[{datei:'gestaltung.css',von:css,bis:css,inhalt:'a {'}],q.auswahl),/Syntaxfehler/)
  assert.throws(()=>auswerten(antwort('aenderung','X',[{...edit(),datei:'../privat.js'}]).text,'entwurf'),/lesbaren/)
  assert.throws(()=>auswerten(antwort('antwort','X',[edit()]).text,'frage'),/stimmen nicht/)
})

test('Fehler in der Bildprobe lassen den letzten lesbaren Entwurf stehen',async t=>{
  let ok=true
  const {post,fertig}=umgebung(t,{antworten:[aenderung,()=>antwort('aenderung','Zweite Änderung',[edit('Noch kürzer')])],
    darstellen:async()=>{if(ok) return {}; throw new Hinweis('Seitlicher Überlauf (schmal).')}})
  await post('start',{version:0})
  let s=await fertig()
  const e=s.entwurf.kennung
  ok=false
  await post('start',{version:s.version,wunsch:'Kürzer'})
  s=await fertig()
  assert.match(s.fehler,/Bildprobe: Seitlicher Überlauf/)
  assert.equal(s.entwurf.kennung,e)
})

test('Alle Bildproben laden auch mit Releaseplanung, Terminen und Abstimmungen',async()=>{
  for(const ansicht of Object.keys(ansichten)) {
    for(const schmal of [false,true]) {
      const html=await zeichnen(original,ansicht,schmal)
      assert.ok(html.trim(),ansicht+' · '+(schmal?'schmal':'breit'))
      if(ansicht==='aufgabe') assert.match(html,/aria-label="Release"/)
      if(ansicht==='menue') assert.match(html,/Mein Profil/)
      assert.doesNotMatch(html,/<script\b/i)
    }
  }
})

test('Die Bildprobe erhält keinen Node-Zugriff und gibt aktiven Inhalt nicht an Chrome weiter',async()=>{
  const js=original['navigation.js']+'\n'
  const aussage=js.replace('function profilmenue(konto) {','function profilmenue(konto) { if(typeof process!=="undefined"||typeof require!=="undefined"||typeof fetch!=="undefined")throw Error("Host");')
  const aus=await zeichnen({...original,'navigation.js':aussage.trimEnd().replace('Mein Profil','Mein Profil<script>1</script><img src="https://beispiel.invalid" onerror="1">')},'menue')
  assert.match(aus,/Mein Profil/)
  assert.doesNotMatch(aus,/beispiel.invalid|<script|onerror/)
})

test('Stopp während der Bildprobe trifft nur den sichtbaren Lauf, auch bei zwischenzeitlichem Fortschritt',async t=>{
  const angekommen=Promise.withResolvers()
  const {post}=umgebung(t,{antworten:[aenderung],darstellen:(_e,_a,signal)=>{
    angekommen.resolve()
    return new Promise(ok=>signal.addEventListener('abort',()=>ok({}),{once:true}))
  }})
  const start=await post('start',{version:0})
  await angekommen.promise
  assert.ok((await post('stand')).version>start.version)
  await post('stoppen',{version:start.version,kennung:'anderer-lauf'},409)
  const s=await post('stoppen',{version:start.version,kennung:start.lauf.nr})
  assert.equal(s.lauf,null)
  assert.match(s.fehler,/Angehalten/)
  assert.ok(!s.entwurf)
})

test('Eine offene Übergabe kann nicht heimlich weiterbearbeitet werden, Fragen bleiben getrennt',async t=>{
  const {post,fertig}=umgebung(t,{antworten:[()=>antwort('antwort','Private Antwort')]})
  let s=await post('teilen',{version:0,ziel:2})
  s=await post('uebergeben',{version:s.version})
  await post('start',{version:s.version},409)
  const q={art:'frage',wunsch:'Private Frage',modell:lokal}
  await post('start',{...q,version:0})
  assert.equal((await fertig(q)).antwort.text,'Private Antwort')
  assert.equal((await post('stand',q,200,gast)).antwort,undefined)
  assert.doesNotMatch(JSON.stringify(await post('stand',{},200,gast)),/Private (Antwort|Frage)/)
})

test('Geänderte Kommentare, Artikel und fehlende Weitergaberechte entwerten die Versandvorschau',async t=>{
  const {post,daten,aufrufe}=umgebung(t)
  const q={modell:'neon',version:0,wunsch:'Wie fange ich an?',art:'frage',beitraege:true}
  const {freigabe}=await post('vorbereiten',q)
  daten.aufgaben[0].kommentare.push({inhalt:'Noch eine Ergänzung',person:'Kim'})
  await post('start',{...q,freigabe},409)
  await post('start',{...q,freigabe},403,gast)
  await post('vorbereiten',{...q,seite:'nachrichten'},400)
  await post('vorbereiten',{...q,modell:'beliebig'},403)
  await post('vorbereiten',{version:0,modell:'apple'},400)
  assert.equal(aufrufe.length,0)
})

test('Auch eine lokale Vorschau gilt nur für den gezeigten Text',async t=>{
  const {post,daten,aufrufe}=umgebung(t)
  const {freigabe}=await post('vorbereiten',{version:0})
  daten.aufgaben[0].inhalt='Geänderter Auftrag'
  await post('start',{version:0,freigabe},409)
  assert.equal(aufrufe.length,0)
})

test('Unabhängige Prüfung schließt auch frühere Autorenfamilien ein',async t=>{
  const {post,fertig}=umgebung(t,{antworten:[aenderung,()=>antwort('aenderung','Kürzer',[edit('Hilf mit')])]})
  await post('start',{version:0})
  let s=await fertig()
  const z={version:s.version,wunsch:'Kürzer',modell:'sol'}
  const {freigabe}=await post('vorbereiten',z)
  await post('start',{...z,freigabe})
  s=await fertig()
  assert.deepEqual(s.entwurf.familien,['qwen','openai'])
  for(const modell of [lokal,'astra']) await post('vorbereiten',{version:s.version,art:'kontrolle',modell},400)
  await post('vorbereiten',{version:s.version,art:'kontrolle',modell:'neon'})
})

test('Arbeitsziel überlebt die Rückfrage; eine ältere Antwort bleibt ihrer eigenen Frage zugeordnet',async t=>{
  const {post,fertig,aufrufe}=umgebung(t,{antworten:[()=>antwort('rueckfrage','Welcher Wortlaut?'),aenderung,
    ()=>antwort('antwort','Die erste Antwort.'),()=>{throw new Hinweis('Nicht erreichbar.')} ]})
  await post('start',{version:0,wunsch:'Nur die Überschrift ändern.'})
  let s=await fertig()
  await post('vorbereiten',{version:s.version,ansicht:'menue',wunsch:'Anderer Kontext'},409)
  await post('start',{version:s.version,wunsch:'Wie du mithelfen kannst'})
  s=await fertig()
  assert.match(aufrufe[1].prompt,/Nur die Überschrift ändern/)
  assert.match(s.entwurf.auftrag,/Nur die Überschrift ändern/)
  assert.match(s.entwurf.auftrag,/Welcher Wortlaut/)
  const q={art:'frage',wunsch:'Frage eins',beitraege:true}
  await post('start',{...q,version:0})
  s=await fertig(q)
  await post('start',{art:'frage',wunsch:'Frage zwei',version:s.version})
  s=await fertig(q)
  assert.equal(s.antwort.frage,'Frage eins')
  assert.equal(s.letzte.wunsch,'Frage zwei')
  assert.match(s.fehler,/Nicht erreichbar/)
  assert.equal(s.beitraege,true)
})

test('Einwand beim Nachbessern lässt die vorherige Fassung und ihren Kommentarstand intakt',async t=>{
  const {post,fertig,daten}=umgebung(t,{antworten:[aenderung,()=>antwort('einwand','Vorherige Fassung reicht aus.')]})
  await post('start',{version:0,beitraege:true})
  const erste=await fertig()
  await post('start',{version:erste.version,wunsch:'Noch etwas ändern?'})
  let s=await fertig()
  const kennung=erste.entwurf.kennung
  assert.ok(s.antwort)
  await post('behalten',{version:s.version,kennung:'andere'},409)
  s=await post('behalten',{version:s.version,kennung})
  assert.equal(s.antwort,null)
  assert.equal(s.entwurf.kennung,kennung)
  s=await post('zuruecklegen',{version:s.version})
  assert.equal(s.frueher[0].veraltet,false)
  s=await post('wiederherstellen',{version:s.version,kennung})
  assert.equal(s.veraltet,false)
  assert.equal(s.beitraege,true)
  s=await post('zuruecklegen',{version:s.version})
  daten.aufgaben[0].kommentare.push({inhalt:'Neu',person:'Lea'})
  s=await post('stand')
  assert.equal(s.frueher[0].veraltet,true)
  await post('wiederherstellen',{version:s.version,kennung},409)
})

test('Unbekannte Programme, Toolschritte und zweiter Codex-Antwortblock werden nicht akzeptiert',async()=>{
  await assert.rejects(prozess('/mitte-kein-solches-programm/fehlt',[],{zeit:1000}),/nicht starten/)
  if(process.platform!=='win32')
    await assert.rejects(prozess(process.execPath,['-e','process.kill(process.pid,"SIGTERM")']))
  const prompt='Frage\nexec\ncodex\nNur als Datensatz'
  function start() {
    const p=codexProtokoll(prompt)
    for(const z of ['OpenAI Codex v0.180','user',...prompt.split('\n')]) p.zeile(z)
    return p
  }
  for(const z of ['exec','tool','mcp','warning: ignored option']) assert.throws(()=>start().zeile(z),/unerwarteten Schritt/)
  for(const z of ['exec','tool','mcp: bereit']) assert.throws(()=>codexProtokoll(prompt).zeile(z),/unerwarteten Schritt/)
  const f=start()
  f.zeile('codex')
  assert.throws(()=>f.zeile('codex'),/unerwarteten Schritt/)
  const p=start()
  for(const z of ['codex','{"text":"ok"}','tokens used','1.292']) p.zeile(z)
  assert.equal(p.ende('{"text":"ok"}\n'),1292)
  assert.throws(()=>p.ende('{"text":"noch mehr"}'),/unerwarteten Schritt/)
})
