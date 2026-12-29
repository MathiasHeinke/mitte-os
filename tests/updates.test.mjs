import test from 'node:test'
import assert from 'node:assert/strict'
import { arbeitsbereich } from './arbeitsbereich.mjs'
import { oeffentlicheUpdates } from '../apps/web/neuerungen.js'

test('Website und Changelog haben dieselbe Reihenfolge und dieselben öffentlichen Beiträge',()=>{
  const {ausfuehren}=arbeitsbereich()
  const abschnitte=ausfuehren('neuigkeiten()').split('<section').slice(1)
  const {versionen,namen}=oeffentlicheUpdates()
  assert.deepEqual(versionen.map(v=>v.nummer),['0.4','0.3','0.2','0.1'])
  assert.deepEqual(versionen.filter(v=>v.aktuell).map(v=>v.nummer),[ausfuehren('aktuelleVersion')])
  for (const [i,v] of versionen.entries()) {
    assert.ok(abschnitte[i].includes('<h2>v'+v.nummer))
    assert.equal(abschnitte[i].split('<li>').length-1,v.eintraege.length)
    for (const e of v.eintraege) {
      assert.ok(namen[e.konto])
      assert.ok(abschnitte[i].replace(/<[^>]*>/g,'').includes(e.text))
      for (const ziel of e.quellen) assert.ok(abschnitte[i].includes('mitte-os/'+ziel))
    }
    for (const symbol of v.auswahl) assert.ok(v.eintraege.some(e=>e.symbol===symbol))
  }
})

test('PR #62 ist mit dem ursprünglichen Beitrag und ohne private Profilzuordnung verlinkt',()=>{
  const {ausfuehren}=arbeitsbereich()
  const {versionen,namen}=oeffentlicheUpdates()
  const beitrag=versionen.find(v=>v.nummer==='0.4').eintraege.find(e=>e.quellen.includes('pull/62'))
  assert.equal(namen[beitrag.konto],'Arthur Liebhardt')
  assert.ok(beitrag.quellen.some(z=>z.startsWith('commit/e3eb7b9')))
  const html=ausfuehren(`daten.konten.push({status:'aktiv',name:'Arthur Liebhardt',foto:'aaaaaaaaaaaaaaaa'})
    beitragsbild('arthurliebhardt')`)
  assert.match(html,/>A<\/span>/)
  assert.doesNotMatch(html,/<img/)
})

test('Die Freigabe ist ausdrücklich erforderlich und überträgt keine Profildaten',()=>{
  const {ausfuehren}=arbeitsbereich()
  const ausgabe=ausfuehren(`
    delete versionsfolge[0].oeffentlich
    versionsfolge[1].oeffentlich=false
    versionsfolge[3].oeffentlich=false
    mitwirkende.christianreber.profilname="Nur intern"
    JSON.stringify(oeffentlicheUpdates())
  `)
  assert.deepEqual(JSON.parse(ausgabe).versionen.map(v=>v.nummer),['0.2'])
  assert.doesNotMatch(ausgabe,/Nur intern|profilname|peerrich|shayansal|\/os\//)
})

test('Die Web-Ergänzungen behalten den Veröffentlichungstag von v0.4 bei',()=>{
  const [version]=oeffentlicheUpdates().versionen
  assert.equal(version.tag,'2026-12-27')
  for (const pr of [83,94,96]) assert.ok(version.eintraege.some(e=>e.quellen.includes('pull/'+pr)))
  assert.ok(!version.eintraege.some(e=>e.quellen.includes('pull/89')))
})
