// Ausschließlich erfundene Daten in einer eigenen lokalen Prüfdatenbank. Alle Mails bleiben im Speicher.
import {randomUUID} from 'node:crypto'
import {pruefumgebung} from './pruefumgebung.mjs'
import assert from 'node:assert/strict'

const ende=[]
const u=await pruefumgebung({after:fn=>ende.push(fn)},Number(process.argv[2]||4324))
const passwort='Mitte-Roadmap-2026!'
const id='04abcde0-1234-41bc-beef-001122334456'
async function beenden() {
  for (const fn of ende.reverse()) await fn()
}
process.once('SIGINT',beenden)
process.once('SIGTERM',beenden)

for (const name of ['Kim','Max','Lea']) {
  const uid=randomUUID()
  u.konten.set(uid,passwort)
  u.faktoren.add(uid)
  await u.pool.query('INSERT INTO mitte.konto(mail,name,uid,verwaltung,ort) VALUES($1,$2,$3,$4,$5)',
    [name.toLowerCase()+'@example.org',name+' Beispiel',uid,name==='Kim',{Kim:'Berlin',Max:'Bremen',Lea:'Hamburg'}[name]])
}

const jetzt=Date.now()-60000
const frage={id,titel:'Was brauchen wir für unser nächstes Treffen?',person:'Max Beispiel',zeit:jetzt,projekt:'',
  grund:'Wie können wir neue Mitglieder besser einbeziehen?',verlauf:[],entwurf:'',beitraege:[
    {person:'Lea Beispiel',zeit:jetzt+1000,anzahl:0,zustimmung:[],inhalt:'Ich übernehme die Begrüßung und zeige den Arbeitsbereich.'},
    {person:'Kim Beispiel',zeit:jetzt+2000,anzahl:0,zustimmung:[],inhalt:'**Unser Vorschlag** für das Treffen mit [@Lea Beispiel](/os/mitglieder/3)\n\n- Kurze Vorstellungsrunde\n- [Fragen sammeln](https://example.org)'}]}
await u.pool.query("INSERT INTO mitte.eintrag(bereich,id,fassung,autor,inhalt) VALUES ('fragen',$1,1,2,$2)",[id,frage])
await u.pool.query('UPDATE mitte.stand SET version=version+1')

const b=u.browser()
await b('/anmelden',{mail:'kim@example.org',passwort})
assert.equal((await b('/zweiter-faktor',{code:'123456'})).status,303)
for (const [name,art,nachricht] of [
  ['Nora','frage','Bei welchem Thema möchtest du als Erstes mitarbeiten?'],
  ['Luca','zusage','Wir freuen uns, dass du unser Team verstärkst. Die Einladung zur Registrierung folgt separat.'],
  ['Alex','absage','Vielen Dank für deine Bewerbung. Leider können wir dir dieses Mal keinen Platz anbieten.']
]) {
  const {id}=await (await b('/api/bewerbungen',{aktion:'eingang',name:name+' Muster',mail:name.toLowerCase()+'@example.org',
    inhalt:'Ich möchte den nächsten Bürgerdialog mitorganisieren.',eingang:'2026-01-15'},1)).json()
  assert.equal((await b('/api/bewerbungen',{aktion:'pruefung',id},1)).status,200)
  const r=await b('/api/bewerbungen/mcp?app=Beispielassistent',{id,stand:2,art,nachricht},1)
  assert.equal(r.status,200)
}
console.log(u.ort+'/os/frage/'+id)
console.log(u.ort+'/os/mitglieder/bewerbungen/1')
