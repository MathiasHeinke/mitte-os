// Nach der Veröffentlichung ohne Anmeldung prüfen. Keine Fotos auf der Prüfmaschine ablegen.
import assert from 'node:assert/strict'
import { oeffentlicheUpdates } from '../apps/web/neuerungen.js'

const ursprung=process.argv[2] || 'https://staging.mitte.de'
const abrufen=pfad=>fetch(new URL(pfad,ursprung),{redirect:'error',signal:AbortSignal.timeout(20000)})
const seite=await abrufen('/updates/')
assert.equal(seite.status,200)
const html=await seite.text()
const {versionen,namen}=oeffentlicheUpdates()
const eintraege=versionen.flatMap(v=>v.eintraege)
const personen=[...html.matchAll(/class="person" href="https:\/\/github.com\/([^"]+)"([^]*?)<\/a>/g)]
assert.equal(personen.length,eintraege.length,'Anzahl der Beiträge auf der Website prüfen')
for (const [i,[,konto,inhalt]] of personen.entries()) {
  assert.equal(konto,eintraege[i].konto)
  assert.ok(inhalt.includes('src="/updates/mitwirkende/'+konto.toLowerCase()+'.webp"'),'Porträt im Beitrag fehlt für '+konto)
}
for (const konto of Object.keys(namen)) {
  const bild=await abrufen('/updates/mitwirkende/'+konto.toLowerCase()+'.webp')
  assert.equal(bild.status,200,'Beitragskonto und Profilfoto prüfen für '+konto)
  assert.equal(bild.headers.get('content-type'),'image/webp')
  assert.equal(bild.headers.has('set-cookie'),false)
  const daten=Buffer.from(await bild.arrayBuffer())
  assert.equal(daten.toString('ascii',8,12),'WEBP')
  assert.equal(daten.readUInt32LE(4)+8,daten.length)
}
console.log(eintraege.length+' Beiträge und '+Object.keys(namen).length+' Porträts geprüft.')
