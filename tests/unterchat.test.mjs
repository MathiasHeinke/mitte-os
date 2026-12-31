import test from 'node:test'
import assert from 'node:assert/strict'
import unterchat from '../apps/web/unterchat.js'
import {arbeitsbereich} from './arbeitsbereich.mjs'
import {projektprobe} from './projektbeispiel.mjs'

function beispiel() {
  const daten={projekte:[{id:'plattform'}],aufgaben:[{id:'bild',erstelltVon:'Kim',projekt:'plattform'}],
    konten:[{name:'Kim'},{name:'Alex'}],fragen:[],teams:[]}
  projektprobe(daten)
  return daten
}

test('Unterchat zeigt nur den Ausgangsbeitrag und alle seine Nachkommen in Originalreihenfolge',()=>{
  const [f]=beispiel().fragen
  assert.deepEqual([...unterchat.zweig(f.beitraege,1)],[1,3,4])
  assert.deepEqual([...unterchat.zweig(f.beitraege,2)],[2])
  for (const n of [0,-1,'1',1.5,3,9]) assert.equal(unterchat.wurzel(f,n),false)
  assert.equal(unterchat.wurzel({...f,projekt:''},1),false)
})

test('Private Nachrichten sind keine Projektfragen. Alte Daten brauchen keine neuen Felder.',()=>{
  const alt={projekte:[],aufgaben:[{id:'a'}],fragen:[{id:'f',beitraege:[]}],nachrichten:[{id:'n'}]}
  assert.ok(unterchat.gueltig(alt,alt,'Kim'))
  assert.ok(!unterchat.gueltig(alt,{...alt,aufgaben:[{id:'neu',erstelltVon:'Kim',frage:'n',unterchat:1}]},'Kim'))
})

test('Verknüpfungen bleiben im Projekt, sind unveränderlich und werden nicht fremden Konten zugeschrieben',()=>{
  const alt=beispiel()
  const pruefen=neu=>unterchat.gueltig(alt,neu,'Kim')
  assert.ok(pruefen(alt))
  for (const falsch of [{unterchat:2},{unterchat:undefined},{frage:'wechsel'},{projekt:'fremd'}]) {
    const neu=structuredClone(alt)
    Object.assign(neu.aufgaben[0],falsch)
    assert.ok(!pruefen(neu))
  }
  for (const aenderung of [{erstelltVon:'Alex'},{unterchat:3},{projekt:''},{frage:'wechsel'},{}]) {
    const neu=structuredClone(alt)
    neu.aufgaben.push({...alt.aufgaben[0],id:'neu',...aenderung})
    assert.equal(pruefen(neu),Object.keys(aenderung).length===0)
  }
  for (const abschnitt of ['',' Leer','a'.repeat(61),{},null]) {
    const neu=structuredClone(alt)
    neu.fragen.push({...alt.fragen[1],id:'neu',abschnitt})
    assert.ok(!pruefen(neu))
  }
})

test('Projektansicht und Rückweg bleiben lokal, ungültige Ziele erlauben keine Antwort',()=>{
  const {oeffnen,ausfuehren}=arbeitsbereich()
  ausfuehren('Object.assign(daten,'+JSON.stringify(beispiel())+'); ({projekte,fragen,aufgaben}=daten)')
  oeffnen('projekt/plattform/fragen')
  assert.match(ausfuehren('projektseite()'),/Kontomenü.*Startseite/s)
  oeffnen('frage/profil?unterchat=3')
  assert.doesNotMatch(ausfuehren('gespraech()'),/textarea/)
  oeffnen('frage/profil?unterchat=1')
  assert.equal(ausfuehren('unterchat.nummer(frage)'),1)
  ausfuehren('profil().staging=true')
  assert.equal(ausfuehren('unterchat.nummer(frage)'),0)
  assert.doesNotMatch(ausfuehren('gespraech()'),/Unterchat/)
})

test('Leere Unterchats haben eine eigene Identität; Umbenennen verändert keine Beiträge',()=>{
  const alt=beispiel(),neu=structuredClone(alt)
  const id='u-59a30af7-285b-4b9f-aee7-49b0c05e1f12'
  const f=neu.fragen[0]
  f.unterchats.push({id,name:'Kontowechsel',person:'Alex'})
  assert.equal(unterchat.gueltig(alt,neu,'Alex'),true)
  assert.equal(unterchat.gueltig(alt,neu,'Kim'),false)
  assert.deepEqual([...unterchat.zweig(f.beitraege,id)],[])
  assert.deepEqual(f.beitraege,alt.fragen[0].beitraege)
  const danach=structuredClone(neu)
  danach.fragen[0].unterchats[2].name='Anmeldung'
  assert.equal(unterchat.gueltig(neu,danach,'Alex'),true)
  assert.equal(unterchat.gueltig(neu,danach,'Dritte Person'),false)
  assert.equal(unterchat.gueltig(neu,danach,'Kim'),true)
  const beitraege=[{unterchat:id},{},{antwortAuf:1},{antwortAuf:2},{antwortAuf:3},{unterchat:id}]
  assert.deepEqual([...unterchat.zweig(beitraege,id)],[1,3,5,6])
  assert.deepEqual([...unterchat.zweig(beitraege,2)],[2,4])
})

test('Unzulässige Änderungen an Namen, Zuordnung und Beteiligten werden abgewiesen',()=>{
  const alt=beispiel()
  alt.konten=[{name:'Kim',konto:1,status:'aktiv'},{name:'Alex',konto:2,status:'aktiv'},{name:'Inaktiv',konto:3,status:'inaktiv'}]
  const pruefen=aendern=>{
    const neu=structuredClone(alt)
    aendern(neu.fragen[0])
    return unterchat.gueltig(alt,neu,'Kim')
  }
  for(const name of ['',null,'X'.repeat(61),'abMeldung','A\nB',' Test']) {
    assert.equal(pruefen(f=>f.unterchats[0].name=name),false)
  }
  assert.equal(pruefen(f=>f.unterchats.pop()),false)
  assert.equal(pruefen(f=>f.unterchats[0].person='Alex'),false)
  assert.equal(pruefen(f=>f.unterchats[0].id=2),false)
  assert.equal(pruefen(f=>f.beitraege.push({unterchat:'unbekannt'})),false)
  for(const liste of [[2,2],[3],[0],['2'],null]) {
    assert.equal(pruefen(f=>f.unterchats[0].beteiligte=liste),false)
  }
  assert.equal(pruefen(f=>f.unterchats[0].beteiligte=[2]),true)
  assert.equal(pruefen(f=>f.beteiligte=[2]),true)
  alt.fragen[0].verlauf.push({abgeschlossen:true})
  assert.equal(pruefen(f=>f.unterchats[0].name='Anders'),false)
  assert.equal(pruefen(f=>f.beteiligte=[2]),false)
})

test('Aufgaben, Feedback und Dokumentation bleiben Kommentare; Agenten sind keine Mitglieder oder Links',()=>{
  const {oeffnen,ausfuehren}=arbeitsbereich()
  for (const ziel of ['aufgabe/a1','feedback','wissen/aufgaben']) {
    oeffnen(ziel)
    const html=ausfuehren("diskussionsverlauf([{person:'Kim Beispiel',zeit:1,inhalt:'Text'}])")
    assert.match(html,/id="kommentar"/)
    assert.doesNotMatch(html,/chat-neu|chat-mitglieder|chat-name|zweigverlauf/)
    assert.equal(ausfuehren("verweise.treffer('').some(e=>e.gruppe==='KI-Agenten')"),false)
  }
  oeffnen('frage/modelle')
  assert.equal(ausfuehren("verweise.treffer('',true).filter(e=>e.gruppe==='KI-Agenten').length"),3)
  const marke=ausfuehren("beitraege.lesen('[@EVE](/os/agent/eve)')")
  assert.match(marke,/class="agentenmarke"/)
  assert.doesNotMatch(marke,/href=|<a /)
  ausfuehren('profil().staging=true')
  assert.doesNotMatch(ausfuehren("beitraege.lesen('[@EVE](/os/agent/eve)')"),/agentenmarke/)
})
