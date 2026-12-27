import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { lokal } from '../apps/ki/lokal.mjs'
import { ablage } from '../apps/mcp/sitzung.mjs'
import { mcp, ordner } from './mcpverbindung.mjs'
import { original } from '../apps/ki/quellen.mjs'

const umgebung={MITTE_VORSCHLAEGE:'1',MITTE_SCHREIBEN:'1'}
const id='MIT-16'
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
async function vorbereiten(t,optionen={}) {
  const ort=await ordner(t),start=()=>lokal(join(ort,'dienst'),{fluechtig:true,...optionen})
  const w=await start()
  let offen=true
  t.after(()=>offen?w.ende():null)
  async function agent(i,env=umgebung) {
    const home=await ordner(t)
    ablage(w.ort,{XDG_CONFIG_HOME:home}).schreiben({keks:w.profile[i].cookie,bis:Date.now()+3600000})
    return mcp(t,w.ort,home,env)
  }
  async function app(aktion,daten={},i=0,status=200) {
    const {cookie,id}=w.profile[i]
    const res=await fetch(w.ort+'/api/vorschlaege',{method:'POST',
      headers:{cookie,origin:w.ort,'X-Mitte-Profil':String(id),'Content-Type':'application/json'},
      body:JSON.stringify({id:'profilbild',aktion,...daten})})
    assert.equal(res.status,status,aktion+' '+res.status)
    return status===200?res.json():null
  }
  return {ort,w,agent,app,beenden:async()=>{offen=false;await w.ende()},start}
}

test('Aufgabe → stdio → App: getrennte Git-Zweige, Varianten, Ableitung, Kommentar und Auswahl',async t=>{
  const {ort,app,agent}=await vorbereiten(t)
  const alt=await agent(0,{MITTE_SCHREIBEN:'1'})
  const lesen=await agent(0,{MITTE_VORSCHLAEGE:'1'})
  const gast=await agent(1)
  const namen=async a=>(await a.client.listTools()).tools.map(w=>w.name)
  assert.ok(!(await namen(alt)).includes('vorschlaege_lesen'))
  assert.ok((await namen(lesen)).includes('fassung_lesen'))
  assert.ok(!(await namen(lesen)).includes('vorschlag_einreichen'))
  assert.ok(!(await namen(gast)).includes('fassung_auswaehlen'))
  await gast.scheitert('vorschlaege_lesen',{id},/Zugang|Berechtigung/)
  const anfang=await app('liste')
  const einladung={stand:anfang.stand,vorgang:randomUUID(),mitglied:2}
  await app('einladen',einladung)
  await app('einladen',einladung)
  const {stand}=await gast.rufen('vorschlaege_lesen',{id})
  assert.notEqual(anfang.stand,stand)
  const neu={titel:'Variante',inhalt:'Nur im Menü.',stand,vorgang:randomUUID()}
  await app('einreichen',{...neu,stand:anfang.stand},0,409)
  const auftrag={...neu,vorgang:randomUUID(),titel:'Kompakt',id}
  const [a,b]=await Promise.all([app('einreichen',neu),gast.rufen('vorschlag_einreichen',auftrag)])
  assert.notEqual(a.zweig,b.zweig)
  assert.equal(a.eltern,b.eltern)
  assert.equal((await gast.rufen('vorschlag_einreichen',auftrag)).commit,b.commit)
  await gast.scheitert('vorschlag_einreichen',{...auftrag,titel:'Anders'},/verwendet|Stand/)
  const kind={...auftrag,vorgang:randomUUID(),von:a.commit,titel:'Mit Trennlinie'}
  await gast.scheitert('vorschlag_einreichen',{...kind,zweig:a.zweig},/Variante|Berechtigung/)
  const c=await gast.rufen('vorschlag_einreichen',kind)
  assert.equal(c.eltern,a.commit)
  assert.notEqual(c.zweig,a.zweig)
  const weiter={...kind,von:c.commit,zweig:c.zweig,vorgang:randomUUID(),inhalt:'Der Name darf umbrechen.'}
  const d=await gast.rufen('vorschlag_einreichen',weiter)
  assert.equal(d.nummer,2)
  assert.equal(d.eltern,c.commit)
  await gast.scheitert('vorschlag_einreichen',{...weiter,vorgang:randomUUID()},/neuere|Stand/)
  const kommentar={id,commit:c.commit,inhalt:'Noch zu eng',stand,vorgang:randomUUID()}
  await gast.rufen('fassung_kommentieren',kommentar)
  await gast.rufen('fassung_kommentieren',kommentar)
  const gelesen=await app('fassung',{commit:c.commit})
  assert.equal(gelesen.kommentare.length,1)
  assert.equal(gelesen.kommentare[0].wer.id,2)
  assert.equal((await app('fassung',{commit:d.commit})).kommentare.length,0)
  const wahl={stand,entscheidung:0,commit:d.commit,vorgang:randomUUID(),grund:'Der lange Name passt.'}
  await app('auswaehlen',wahl,1,403)
  await app('auswaehlen',{...wahl,commit:c.commit},0,409)
  await app('auswaehlen',wahl)
  await app('auswaehlen',{...wahl,commit:b.commit,vorgang:randomUUID()},0,409)
  const nachWahl=await gast.rufen('vorschlaege_lesen',{id})
  assert.equal(nachWahl.auswahl[0].commit,d.commit)
  assert.equal(nachWahl.fassungen.find(s=>s.commit===c.commit).kopf,false)
  assert.equal(nachWahl.fassungen.find(s=>s.commit===d.commit).kopf,true)
  const bundle=join(ort,'vorschlag.bundle')
  await writeFile(bundle,Buffer.from((await app('paket')).paket,'base64'))
  git(ort,'clone','--bare',bundle,'auszug')
  const depot=join(ort,'auszug')
  git(depot,'bundle','verify',bundle)
  git(depot,'fsck','--strict')
  assert.equal(git(depot,'rev-parse','vorschlag-'+d.zweig),d.commit)
  assert.equal(git(depot,'rev-parse',d.commit+'^^'),a.commit)
  assert.equal(git(depot,'rev-list','--all','--count'),'5')
  assert.match(git(depot,'show',d.commit+':MITTE/Vorschlag.md'),/umbrechen/)
  await app('entfernen',{...einladung,stand,vorgang:randomUUID()})
  await gast.scheitert('fassung_lesen',{id,commit:c.commit},/Zugang|Berechtigung/)
  await app('paket',{},1,403)
})

test('Echter git diff als Codevorschlag, fremde Pfade und veraltete Köpfe',async t=>{
  let proben=0
  const {ort,app,agent,w,beenden,start}=await vorbereiten(t,{probe:async()=>{proben++;throw Error()}})
  const {rufen,scheitert}=await agent(0)
  const {stand}=await rufen('vorschlaege_lesen',{id})
  const zweig={id,stand,vorgang:randomUUID(),titel:'Profil',inhalt:'Oben mit Name.'}
  await rufen('vorschlag_einreichen',zweig)
  await writeFile(join(ort,'quelle.bundle'),Buffer.from((await app('paket')).paket,'base64'))
  git(ort,'clone','-b','ausgang','quelle.bundle','git')
  const pfad=join(ort,'git'),datei='apps/web/navigation.js'
  const text=await readFile(join(pfad,datei),'utf8')
  assert.equal(text,original['navigation.js'])
  await writeFile(join(pfad,datei),text.replace("punkt('konto-profil','person','Mein Profil')","punkt('konto-profil','person','Mein Profil öffnen')"))
  const patch=git(pfad,'diff','ausgang','--','apps/web')+'\n'
  const daten={...zweig,vorgang:randomUUID(),patch}
  await scheitert('vorschlag_einreichen',{...daten,patch:patch.replaceAll('navigation.js','fremd.js')},/Diff|Stand/)
  const f=await rufen('vorschlag_einreichen',daten)
  const inhalt=await rufen('vorschlag_quelltext',{id,commit:f.commit,datei:'navigation.js',ab:270})
  assert.ok(inhalt.inhalt.includes('Mein Profil öffnen'))
  await writeFile(join(ort,'weiter.bundle'),Buffer.from((await app('paket')).paket,'base64'))
  git(pfad,'fetch','../weiter.bundle','refs/heads/vorschlag-'+f.zweig)
  assert.equal(git(pfad,'show','FETCH_HEAD:'+datei),(await readFile(join(pfad,datei),'utf8')).trim())
  const css='apps/web/gestaltung.css'
  const stil=await readFile(join(pfad,css),'utf8')
  await writeFile(join(pfad,css),stil+'\n#profilmenue .person {padding:2px}\n')
  const delta=git(pfad,'diff','ausgang','--',css)+'\n'
  const folge={...daten,patch:delta,von:f.commit,zweig:f.zweig,vorgang:randomUUID()}
  await scheitert('vorschlag_einreichen',folge,/Diff-Basis/)
  const weiter=await rufen('vorschlag_einreichen',{...folge,gegen:'vorgaenger'})
  assert.equal(weiter.eltern,f.commit)
  const altImport=await fetch(w.ort+'/api/ki',{method:'POST',
    headers:{cookie:w.profile[0].cookie,origin:w.ort,'X-Mitte-Profil':'1','Content-Type':'application/json'},
    body:JSON.stringify({aktion:'git-uebernehmen',id:'profilbild',seite:'aufgabe',art:'entwurf',git:true,
      commit:f.commit,weiter:true,version:0})})
  assert.equal(altImport.status,409)
  assert.equal(proben,0)
  const mitStil=await rufen('vorschlag_quelltext',{id,commit:weiter.commit,datei:'navigation.js',ab:270})
  assert.equal(mitStil.inhalt,inhalt.inhalt)
  const patch3=await rufen('fassung_lesen',{id,commit:weiter.commit})
  assert.match(patch3.patch,/gestaltung\.css/)
  assert.match(patch3.patch,/navigation\.js/)
  await writeFile(join(ort,'fortsetzung.bundle'),Buffer.from((await app('paket')).paket,'base64'))
  git(pfad,'fetch','../fortsetzung.bundle','refs/heads/vorschlag-'+weiter.zweig)
  const zurueck=git(pfad,'diff',weiter.commit,'ausgang','--',css)+'\n'
  const nurJs=await rufen('vorschlag_einreichen',{...folge,vorgang:randomUUID(),gegen:'vorgaenger',
    von:weiter.commit,patch:zurueck})
  const vierte=await rufen('fassung_lesen',{id,commit:nurJs.commit})
  assert.doesNotMatch(vierte.patch,/gestaltung\.css/)
  assert.match(vierte.patch,/navigation\.js/)
  const nurAnsicht=await rufen('vorschlag_einreichen',{...zweig,vorgang:randomUUID(),von:nurJs.commit,
    zweig:nurJs.zweig,ansicht:'aufgabe'})
  assert.equal((await rufen('fassung_lesen',{id,commit:nurAnsicht.commit})).ansicht,'aufgabe')
  const ohnePatch=await rufen('vorschlag_einreichen',{...folge,vorgang:randomUUID(),gegen:'vorgaenger',
    von:nurAnsicht.commit,patch:git(pfad,'diff',weiter.commit,'ausgang','--',datei)+'\n'})
  assert.equal(ohnePatch.eltern,nurAnsicht.commit)
  assert.equal((await rufen('fassung_lesen',{id,commit:ohnePatch.commit})).patch,undefined)
  assert.equal((await rufen('vorschlag_quelltext',{id,commit:f.eltern,datei:'navigation.js',ab:270})).inhalt,
    original['navigation.js'].split('\n').slice(269,419).join('\n'))
  const {cookie}=w.profile[0]
  const headers={cookie,origin:w.ort,'X-Mitte-Profil':'1','Content-Type':'application/json'}
  const alt=await (await fetch(w.ort+'/api/stand',{headers})).json()
  alt.daten.aufgaben[0].titel+='.'
  assert.ok((await fetch(w.ort+'/api/stand',{method:'PUT',headers,body:JSON.stringify({daten:alt.daten,version:alt.version,bilder:[]})})).ok)
  assert.equal((await app('fassung',{commit:f.commit})).aktuell,false)
  await app('einreichen',{...zweig,id:'profilbild',vorgang:randomUUID()},0,409)
  await beenden()
  const neu=await start()
  try {
    const res=await fetch(neu.ort+'/api/vorschlaege',{method:'POST',headers:{...headers,cookie:neu.profile[0].cookie,origin:neu.ort},
      body:JSON.stringify({id:'profilbild',aktion:'fassung',commit:f.commit})})
    assert.equal((await res.json()).commit,f.commit)
  } finally {await neu.ende()}
})

test('Quellwechsel, frühere Entscheidung und Widerruf trotz vollem Verlauf',async()=>{
  const {bearbeiten}=await import('../apps/api/vorschlaege.mjs')
  const aufgabe={id:'a',titel:'Profil',inhalt:'Platz für einen Namen'}
  const alt='9'.repeat(40)
  const verlauf={leitung:1,mitglieder:[1,2],kreis:1,basis:'alt',ausgang:alt,
    fassungen:[{commit:'1'.repeat(40),autor:1,zeit:1,basis:'alt',zweig:1,nummer:1}],
    kommentare:[],auswahl:[{wer:1,commit:'1'.repeat(40),grund:'Passend'}],
    vorgaenge:Array.from({length:1500},(_,i)=>({wer:2,nr:String(i)}))}
  const umgebung={aufgabe,verlauf,profil:{id:1},namen:new Map([[1,'Lea'],[2,'Kim']])}
  const rufen=(aktion,werte={})=>bearbeiten(umgebung,{aktion,id:'a',...werte})
  const {wert}=await rufen('liste')
  assert.equal(wert.ausgang,undefined)
  assert.equal(wert.auswahl[0].aktuell,false)
  assert.equal(wert.fassungen[0].passend,false)
  const neu=await rufen('quelle',{datei:'navigation.js',ab:1})
  assert.equal(neu.wert.commit,undefined)
  await rufen('entfernen',{stand:wert.stand,vorgang:randomUUID(),mitglied:2})
  assert.deepEqual(verlauf.mitglieder,[1])
})

test('Ein neuer Ausgangsstand verdrängt keinen früheren Git-Baum',async()=>{
  const {bearbeiten}=await import('../apps/api/vorschlaege.mjs')
  const aufgabe={id:'a',titel:'Profil',inhalt:'Platz für einen Namen'}
  const eingabe={aufgabe,autor:1,profil:{id:1},namen:new Map([[1,'Lea']])}
  const rufen=(aktion,werte={})=>bearbeiten(eingabe,{aktion,id:'a',...werte})
  async function teilen(titel) {
    const {wert}=await rufen('liste')
    const neu=await rufen('einreichen',{stand:wert.stand,vorgang:randomUUID(),titel,inhalt:'Menü'})
    eingabe.verlauf=neu.verlauf
    eingabe.paket=neu.paket
    return neu.wert
  }
  const a=await teilen('Kompakt')
  eingabe.verlauf.basis='basis-der-vorversion'
  assert.equal((await rufen('liste')).wert.ausgang,undefined)
  const b=await teilen('Noch eine Idee')
  assert.notEqual(a.eltern,b.eltern)
  const {wert}=await rufen('quelle',{commit:a.eltern,datei:'navigation.js',ab:1})
  assert.equal(wert.basis,'basis-der-vorversion')
  assert.equal(wert.inhalt,original['navigation.js'].split('\n').slice(0,150).join('\n'))
})

test('Menü-Probe bleibt bei weiteren Klassen und einer zusätzlichen Taste bedienbar',async()=>{
  const {zeichnen}=await import('../apps/ki/ansicht.mjs')
  const js=original['navigation.js'].replace('<div class="personenwahl">',
    '<div class="personenwahl kompakt"><button type="button">Hilfe</button>')
  const verschachtelt=js.replace('<button id="profilknopf"','<div><button id="profilknopf"')
    .replace('<div id="profilmenue"','</div><div id="profilmenue"')
  const html=await zeichnen({...original,'navigation.js':verschachtelt},'menue',true,true,true)
  assert.match(html,/<details class="personenwahl kompakt" open/)
  assert.match(html,/<button type="button">Hilfe<\/button>/)
  assert.match(html,/<summary id="profilknopf"[^>]*>.*?<\/summary>/s)
  assert.match(html,/Alexandra von Winterstein-Bergmann/)
  assert.doesNotMatch(html,/<script\b|aria-expanded="false"/)
})

test('Konflikt und Widerruf zwischen Git und Ablage können keine veraltete Fassung freigeben',async()=>{
  const {ausfuehren}=await import('../apps/api/vorschlagsablage.mjs')
  const {bearbeiten}=await import('../apps/api/vorschlaege.mjs')
  const umgebung={aufgabe:{id:'a',titel:'Profil',inhalt:'Bild'},autor:1,profil:{id:2},
    namen:new Map([[1,'Lea'],[2,'Kim']]),
    verlauf:{leitung:1,mitglieder:[1,2],kreis:1,fassungen:[],kommentare:[],auswahl:[],vorgaenge:[]}}
  const {wert}=await bearbeiten(umgebung,{id:'a',aktion:'liste'})
  let versuche=0
  const teilen={id:'a',aktion:'einreichen',stand:wert.stand,vorgang:randomUUID(),titel:'Menü',inhalt:'Langname'}
  await assert.rejects(ausfuehren(teilen,umgebung.profil,async()=>structuredClone(umgebung),async(alt,neu)=>{
    versuche++
    assert.ok(neu.wert.commit)
    umgebung.verlauf.mitglieder=[1]
    umgebung.verlauf.kreis++
    return false
  }),{status:403})
  assert.equal(versuche,1)
  assert.equal(umgebung.verlauf.fassungen.length,0)
})

test('SQLite verwirft den gemeinsamen Commit bei einem Konflikt mit dem privaten Stand',async t=>{
  const {DatabaseSync}=await import('node:sqlite')
  const {lokaleVorschlaege}=await import('../apps/api/vorschlagsablage.mjs')
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const dienst=lokaleVorschlaege(db,()=>({aufgaben:[{id:'a',titel:'Test',erstelltVon:'Lea'}]}),
    ()=>[{konto:1,name:'Lea',status:'aktiv'}])
  const laden=()=>dienst.aufruf({id:'a',aktion:'liste'},{id:1},()=>true)
  const {stand}=await laden()
  await assert.rejects(dienst.aufruf({id:'a',aktion:'einreichen',stand,vorgang:randomUUID(),
    titel:'Vorschlag',inhalt:'Nur zur Prüfung'},{id:1},()=>true,()=>{throw Error('Konflikt')}),/Konflikt/)
  assert.equal((await laden()).fassungen.length,0)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM vorschlag').get().n,0)
})
