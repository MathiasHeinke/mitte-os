import test from 'node:test'
import assert from 'node:assert/strict'
import unterchat from '../apps/web/unterchat.js'
import {arbeitsbereich} from './arbeitsbereich.mjs'
import {projektprobe} from '../apps/ki/projektprobe.mjs'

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
