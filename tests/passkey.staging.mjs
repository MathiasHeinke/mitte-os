import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto'
import { pruefumgebung } from './pruefumgebung.mjs'
import { beiAnmeldung, fassung } from '../apps/staging/teilnahme.mjs'
import { passkeygeraet } from './passkeygeraet.mjs'
import { passkeyVerwaltung } from '../apps/staging/passkeys.mjs'

const passwort=randomUUID()
const code='123456'

async function starten(t) {
  const u=await pruefumgebung(t)
  async function konto(name,verwaltung=false) {
    const uid=randomUUID(),mail=name.toLowerCase()+'@example.org'
    u.konten.set(uid,passwort)
    u.faktoren.add(uid)
    const {rows}=await u.pool.query('INSERT INTO mitte.konto(mail,name,uid,verwaltung,teilnahme) VALUES($1,$2,$3,$4,$5) RETURNING id',
      [mail,name,uid,verwaltung,beiAnmeldung({meinungen:fassung})])
    return {id:rows[0].id,mail,uid}
  }
  async function mitPasswort(k,pw=passwort) {
    const b=u.browser()
    assert.equal((await b('/anmelden',{mail:k.mail,passwort:pw})).headers.get('location'),'/zweiter-faktor')
    assert.equal((await b('/zweiter-faktor',{code})).headers.get('location'),'/os/')
    return b
  }
  // Die Abfrage für die Anmeldung braucht noch kein Konto.
  const abfragen=b=>b('/api/passkeys/anmelden',{},'ohne').then(r=>r.json())
  async function mitPasskey(geraet,wert,b=u.browser()) {
    const r=await b('/zweiter-faktor',{passkey:JSON.stringify(geraet.verwenden(await abfragen(b),wert)),weiter:'/os/aufgaben'})
    return {b,r,ok:r.status===303 && r.headers.get('location')==='/os/aufgaben'}
  }
  const bestaetigen=(b,k,pw=passwort,c=code)=>b('/api/passkeys/bestaetigen',{passwort:pw,code:c},k.id)
  async function einrichten(b,k,geraet=passkeygeraet(),wert) {
    const o=await b('/api/passkeys/vorbereiten',{},k.id)
    assert.equal(o.status,200)
    return {geraet,r:await b('/api/passkeys/einrichten',geraet.einrichten(await o.json(),wert),k.id)}
  }
  const liste=async b=>(await b('/api/passkeys')).json()
  return {...u,konto,mitPasswort,abfragen,mitPasskey,bestaetigen,einrichten,liste}
}

test('Ein Mitglied richtet Passkeys ein, meldet sich damit an, benennt und entfernt sie',async t=>{
  const u=await starten(t),kim=await u.konto('Kim')
  const b=await u.mitPasswort(kim)
  assert.deepEqual(await u.liste(b),[])
  assert.equal((await b('/api/passkeys/vorbereiten',{},kim.id)).status,403)
  assert.equal((await u.bestaetigen(b,kim)).status,204)
  const erster=await u.einrichten(b,kim),zweiter=await u.einrichten(b,kim)
  assert.equal(erster.r.status,200)
  assert.equal(zweiter.r.status,200)
  const [p,q]=await u.liste(b)
  assert.equal(p.benutzt,null)
  assert.equal(p.name,'Unbekanntes Gerät')
  assert.equal(JSON.stringify([p,q]).includes(erster.geraet.id),false)
  assert.equal((await b(`/api/passkeys/${p.nummer}/benennen`,{name:'  Laptop  '},kim.id)).status,204)
  assert.equal((await b(`/api/passkeys/${p.nummer}/benennen`,{name:' '},kim.id)).status,400)
  const neu=await u.mitPasskey(erster.geraet)
  assert.equal(neu.ok,true)
  assert.equal((await (await neu.b('/api/sitzung')).json()).id,kim.id)
  assert.equal((await u.mitPasskey(erster.geraet)).ok,true)
  const stand=(await u.liste(neu.b)).find(e=>e.nummer===p.nummer)
  assert.equal(stand.name,'Laptop')
  assert.ok(stand.benutzt)
  // Die Bestätigung gilt nur in der Sitzung, in der sie erfolgt ist.
  assert.equal((await neu.b(`/api/passkeys/${p.nummer}/entfernen`,{},kim.id)).status,403)
  assert.equal((await b(`/api/passkeys/${p.nummer}/entfernen`,{},kim.id)).status,204)
  assert.equal((await b(`/api/passkeys/${p.nummer}/entfernen`,{},kim.id)).status,404)
  assert.equal((await u.mitPasskey(erster.geraet)).r.status,401)
  assert.equal((await u.mitPasskey(zweiter.geraet)).ok,true)
  // Passwort und zweiter Faktor bleiben neben Passkeys gültig.
  await u.mitPasswort(kim)
  const {rows}=await u.pool.query("SELECT aktion FROM mitte.protokoll WHERE aktion LIKE 'passkey%' ORDER BY id")
  assert.deepEqual(rows.map(r=>r.aktion),['passkey-eingerichtet','passkey-eingerichtet','passkey-entfernt'])
})

test('Eine Bestätigung übersteht einen Dienstwechsel und die Einrichtung gilt nur einmal',async t=>{
  const u=await starten(t),kim=await u.konto('Kim')
  const b=await u.mitPasswort(kim)
  assert.equal((await u.bestaetigen(b,kim)).status,204)
  const {rows:[profil]}=await u.pool.query(`SELECT k.id,k.generation,k.verwaltung,k.name,k.mail,s.kennung
    FROM mitte.sitzung s JOIN mitte.konto k ON k.id=s.konto WHERE k.id=$1`,[kim.id])
  const dienst=()=>passkeyVerwaltung(u.pool,u.anbieter,{ursprung:'https://mitte.de',domain:'mitte.de'},()=>{})
  const jetzt=Date.now()
  t.mock.method(Date,'now',()=>jetzt+60000)
  const angebot=await dienst().vorbereiten(profil)
  assert.ok(angebot.timeout>0 && angebot.timeout<=240000)
  const antwort=passkeygeraet().einrichten(angebot)
  const versuche=await Promise.allSettled([dienst().einrichten(profil,antwort),dienst().einrichten(profil,antwort)])
  assert.equal(versuche.filter(v=>v.status==='fulfilled').length,1)
  assert.equal(versuche.find(v=>v.status==='rejected').reason.status,400)
  assert.equal((await u.liste(b)).length,1)
})

test('Jede gefälschte oder wiederholte Anmeldung wird abgelehnt',async t=>{
  const u=await starten(t),kim=await u.konto('Kim'),lea=await u.konto('Lea')
  const b=await u.mitPasswort(kim)
  await u.bestaetigen(b,kim)
  const {geraet}=await u.einrichten(b,kim)
  const fremd=generateKeyPairSync('ec',{namedCurve:'P-256'}).privateKey
  const anderesKonto=randomBytes(32).toString('base64url')
  for (const [grund,wert] of Object.entries({
    challenge:{challenge:randomBytes(32).toString('base64url')},ursprung:{ursprung:'https://mitte.de.example.org'},
    testseite:{ursprung:'https://staging.mitte.de'},domain:{domain:'example.org'},signatur:{schluessel:fremd},
    nutzerpruefung:{ohnePruefung:true},konto:{konto:anderesKonto},ohneKonto:{konto:null},art:{art:'webauthn.create'}
  })) {
    const {r,b:gast}=await u.mitPasskey(geraet,wert)
    assert.equal(r.status,401,grund)
    assert.match(await r.text(),/role="alert">Die Anmeldung mit Passkey hat nicht geklappt/)
    assert.equal((await gast('/api/stand')).status,401)
  }
  assert.equal((await u.mitPasskey(passkeygeraet(),{konto:anderesKonto})).r.status,401)

  // Dieselbe Antwort gilt genau einmal und nur im Browser, der sie angefordert hat.
  const c=u.browser(),d=u.browser()
  const antwort=JSON.stringify(geraet.verwenden(await u.abfragen(c)))
  await u.abfragen(d)
  assert.equal((await d('/zweiter-faktor',{passkey:antwort})).status,401)
  assert.equal((await c('/zweiter-faktor',{passkey:antwort})).headers.get('location'),'/os/')
  assert.equal((await c('/zweiter-faktor',{passkey:antwort})).status,401)
  assert.equal((await u.mitPasskey(geraet,{zaehler:1})).r.status,401)

  // Ein gescheiterter Versuch verbraucht die Abfrage.
  const e=u.browser(),o=await u.abfragen(e)
  assert.equal((await e('/zweiter-faktor',{passkey:JSON.stringify(geraet.verwenden(o,{ohnePruefung:true}))})).status,401)
  assert.equal((await e('/zweiter-faktor',{passkey:JSON.stringify(geraet.verwenden(o))})).status,401)
  for (const passkey of ['','{','null','{}']) {
    await u.abfragen(e)
    assert.equal((await e('/zweiter-faktor',{passkey})).status,401)
  }

  // Passwort- und Passkey-Anmeldung lassen sich nicht mischen.
  await u.abfragen(e)
  assert.equal((await e('/zweiter-faktor',{code})).headers.get('location'),'/anmelden')
  assert.equal((await e('/zweiter-faktor')).headers.get('location'),'/anmelden')
  await e('/anmelden',{mail:lea.mail,passwort})
  assert.equal((await e('/zweiter-faktor',{passkey:JSON.stringify(geraet.verwenden(o))})).status,401)
  assert.equal((await e('/api/stand')).status,401)

  // Fremde Ziele nach der Anmeldung bleiben ausgeschlossen.
  const f=u.browser(),g=JSON.stringify(geraet.verwenden(await u.abfragen(f)))
  assert.equal((await f('/zweiter-faktor',{passkey:g,weiter:'https://example.org'})).headers.get('location'),'/os/')
})

test('Abgelaufene Abfragen und Bestätigungen gelten nicht mehr',async t=>{
  const u=await starten(t),kim=await u.konto('Kim')
  const b=await u.mitPasswort(kim)
  await u.bestaetigen(b,kim)
  const {geraet}=await u.einrichten(b,kim)
  const c=u.browser(),antwort=JSON.stringify(geraet.verwenden(await u.abfragen(c)))
  const offen=await (await b('/api/passkeys/vorbereiten',{},kim.id)).json()
  const jetzt=Date.now()
  t.mock.method(Date,'now',()=>jetzt+301000)
  assert.equal((await c('/zweiter-faktor',{passkey:antwort})).status,401)
  assert.equal((await b('/api/passkeys/einrichten',passkeygeraet().einrichten(offen),kim.id)).status,403)
  const [p]=await u.liste(b)
  assert.equal((await b(`/api/passkeys/${p.nummer}/entfernen`,{},kim.id)).status,403)
  // Auch mit neuer Bestätigung bleibt die alte Abfrage ungültig.
  await u.bestaetigen(b,kim)
  assert.equal((await b('/api/passkeys/einrichten',passkeygeraet().einrichten(offen),kim.id)).status,400)
})

test('Einrichten und Entfernen verlangen eine frische Bestätigung des eigenen Kontos',async t=>{
  const u=await starten(t),kim=await u.konto('Kim'),lea=await u.konto('Lea')
  const b=await u.mitPasswort(kim),l=await u.mitPasswort(lea)
  assert.equal((await u.bestaetigen(b,kim,randomUUID())).status,403)
  assert.equal((await u.bestaetigen(b,kim,passwort,'000000')).status,403)
  assert.equal((await b('/api/passkeys/bestaetigen',{passwort},kim.id)).status,403)
  assert.equal((await b('/api/passkeys/bestaetigen',null,kim.id)).status,403)
  assert.equal((await b('/api/passkeys/pruefung',{},kim.id)).status,404)
  // Ohne eingerichteten zweiten Faktor genügt das Passwort nicht.
  u.faktoren.delete(kim.uid)
  assert.equal((await u.bestaetigen(b,kim)).status,403)
  u.faktoren.add(kim.uid)
  assert.equal((await b('/api/passkeys/vorbereiten',{},kim.id)).status,403)
  await u.bestaetigen(b,kim)
  await u.bestaetigen(l,lea)

  // Gefälschte Einrichtungen
  for (const wert of [{challenge:randomBytes(32).toString('base64url')},{ursprung:'https://example.org'},
    {domain:'example.org'},{ohnePruefung:true},{art:'webauthn.get'},{format:'fido-u2f'}]) {
    assert.equal((await u.einrichten(b,kim,passkeygeraet(),wert)).r.status,400,JSON.stringify(wert))
  }
  const {geraet}=await u.einrichten(b,kim)
  // Derselbe Schlüssel lässt sich keinem zweiten Konto zuordnen.
  assert.equal((await u.einrichten(l,lea,geraet)).r.status,409)
  const leas=await u.einrichten(l,lea)
  const [p]=await u.liste(b)

  // Fremde Passkeys sind weder sichtbar noch änderbar und bestätigen kein anderes Konto.
  assert.equal((await u.liste(l)).some(e=>e.nummer===p.nummer),false)
  assert.equal((await l(`/api/passkeys/${p.nummer}/entfernen`,{},lea.id)).status,404)
  assert.equal((await l(`/api/passkeys/${p.nummer}/benennen`,{name:'Fremd'},lea.id)).status,404)
  const neu=await u.mitPasswort(kim)
  const abfrage=async()=>(await neu('/api/passkeys/pruefung',{},kim.id)).json()
  const nachweis=async(g,wert)=>(await neu('/api/passkeys/bestaetigen',{passkey:g.verwenden(await abfrage(),wert)},kim.id)).status
  assert.equal(await nachweis(leas.geraet),403)
  assert.equal(await nachweis(passkeygeraet()),403)
  // Der gescheiterte Versuch oben hat Leas Konto im Gerät hinterlegt.
  const kennung=(await (await b('/api/passkeys/vorbereiten',{},kim.id)).json()).user.id
  assert.equal(await nachweis(geraet,{ohnePruefung:true,konto:kennung}),403)
  assert.equal((await neu(`/api/passkeys/${p.nummer}/entfernen`,{},kim.id)).status,403)
  assert.equal(await nachweis(geraet,{konto:kennung}),204)
  assert.equal((await neu(`/api/passkeys/${p.nummer}/entfernen`,{},kim.id)).status,204)

  // Ohne Sitzung, mit fremdem Profil oder fremder Herkunft geschieht nichts.
  assert.equal((await u.browser()('/api/passkeys')).status,401)
  assert.equal((await b('/api/passkeys/vorbereiten',{},lea.id)).status,401)
  assert.equal((await b('/api/passkeys/vorbereiten',{},kim.id,'https://example.org')).status,403)
  const angebot=await (await b('/api/passkeys/vorbereiten',{},kim.id)).json()
  assert.deepEqual(angebot.pubKeyCredParams.map(p=>p.alg),[-7,-8,-257])
  assert.equal(angebot.authenticatorSelection.userVerification,'required')
  assert.equal((await u.browser()('/api/passkeys/anmelden',{},'ohne','https://example.org')).status,403)
})

test('Ein Konto hat höchstens zehn Passkeys',async t=>{
  const u=await starten(t),kim=await u.konto('Kim'),b=await u.mitPasswort(kim)
  await u.bestaetigen(b,kim)
  for (let i=0;i<10;i++) assert.equal((await u.einrichten(b,kim)).r.status,200)
  assert.equal((await b('/api/passkeys/vorbereiten',{},kim.id)).status,409)
})

test('Beim Gerätewechsel übernimmt das neue Gerät und das alte verliert den Zugang',async t=>{
  const u=await starten(t),kim=await u.konto('Kim')
  const alt=await u.mitPasswort(kim)
  await u.bestaetigen(alt,kim)
  const {geraet:altesGeraet}=await u.einrichten(alt,kim)
  const [alterPasskey]=await u.liste(alt)
  // Auf dem neuen Gerät: Passwort und Code, dann ein eigener Passkey.
  const neu=await u.mitPasswort(kim)
  await u.bestaetigen(neu,kim)
  const {geraet:neuesGeraet}=await u.einrichten(neu,kim)
  assert.equal((await neu(`/api/passkeys/${alterPasskey.nummer}/entfernen`,{},kim.id)).status,204)
  assert.equal((await u.mitPasskey(altesGeraet)).r.status,401)
  assert.equal((await u.mitPasskey(neuesGeraet)).ok,true)
  // Das Entfernen beendet keine Sitzung. Das geschieht über „Angemeldete Geräte“.
  assert.equal((await alt('/api/stand')).status,200)
  const [,andere]=await (await neu('/api/sitzungen')).json()
  assert.ok(andere)
  for (const s of (await (await neu('/api/sitzungen')).json()).filter(s=>!s.aktuell)) {
    await neu(`/api/sitzungen/${s.nummer}/beenden`,{},kim.id)
  }
  assert.equal((await alt('/api/stand')).status,401)
})

test('Nach Verlust des letzten Geräts führt der bisherige Weg zurück und alte Passkeys enden',async t=>{
  const u=await starten(t),kim=await u.konto('Kim')
  const verloren=await u.mitPasswort(kim)
  await u.bestaetigen(verloren,kim)
  const {geraet}=await u.einrichten(verloren,kim)
  const b=u.browser()
  assert.equal((await b('/passwort',{mail:kim.mail})).status,200)
  const mailcode=u.post.at(-1).text.match(/\d{6}/)[0]
  assert.equal((await b('/passwort',{mail:kim.mail,code:mailcode})).headers.get('location'),'/passwort/abschliessen')
  // Der E-Mail-Code allein erlaubt weder Zugang noch einen neuen Passkey.
  assert.equal((await b('/api/passkeys/vorbereiten',{},kim.id)).status,401)
  const neues=randomUUID()
  assert.equal((await b('/passwort/abschliessen',{mail:kim.mail,passwort:neues})).status,303)
  assert.equal((await b('/api/stand')).status,401)
  assert.equal((await verloren('/api/stand')).status,401)
  assert.equal((await u.mitPasskey(geraet)).r.status,401)
  assert.equal((await u.pool.query('SELECT * FROM mitte.passkey')).rowCount,0)
  // Auch danach verlangt die Anmeldung den Code aus der App.
  await b('/anmelden',{mail:kim.mail,passwort:neues})
  assert.equal((await b('/zweiter-faktor',{code:'000000'})).status,401)
  assert.equal((await b('/api/stand')).status,401)
  const zurueck=await u.mitPasswort(kim,neues)
  assert.deepEqual(await u.liste(zurueck),[])
  assert.equal((await u.bestaetigen(zurueck,kim,neues)).status,204)
  const ersatz=await u.einrichten(zurueck,kim)
  assert.equal((await u.mitPasskey(ersatz.geraet)).ok,true)
})

test('Gesperrte Konten kommen auch mit Passkey nicht hinein',async t=>{
  const u=await starten(t),kim=await u.konto('Kim',true),lea=await u.konto('Lea')
  const verwaltung=await u.mitPasswort(kim),b=await u.mitPasswort(lea)
  await u.bestaetigen(b,lea)
  const {geraet}=await u.einrichten(b,lea)
  // Auch ohne Aufräumen durch die Verwaltung zählt der Status des Kontos.
  await u.pool.query('UPDATE mitte.konto SET aktiv=false WHERE id=$1',[lea.id])
  assert.equal((await u.mitPasskey(geraet)).r.status,401)
  await u.pool.query('UPDATE mitte.konto SET aktiv=true WHERE id=$1',[lea.id])
  assert.equal((await u.mitPasskey(geraet)).ok,true)
  const c=u.browser(),antwort=JSON.stringify(geraet.verwenden(await u.abfragen(c)))
  assert.equal((await verwaltung('/verwaltung',{aktion:'sperren',id:lea.id})).status,303)
  assert.equal((await c('/zweiter-faktor',{passkey:antwort})).status,401)
  assert.equal((await verwaltung('/verwaltung',{aktion:'aktivieren',id:lea.id})).status,303)
  assert.equal((await u.mitPasskey(geraet)).r.status,401)
  await u.mitPasswort(lea)
})

test('Die Testversion meldet mit Passkeys an, verwaltet sie aber nicht',async t=>{
  const u=await pruefumgebung(t,0,false,true)
  const uid=randomUUID()
  u.konten.set(uid,passwort)
  u.faktoren.add(uid)
  const {rows:[k]}=await u.pool.query("INSERT INTO mitte.konto(mail,name,uid,teilnahme) VALUES('kim@example.org','Kim',$1,$2) RETURNING id",[uid,beiAnmeldung({meinungen:fassung})])
  const b=u.browser()
  await b('/anmelden',{mail:'kim@example.org',passwort})
  await b('/zweiter-faktor',{code})
  assert.equal((await b('/api/passkeys')).status,200)
  for (const weg of ['bestaetigen','vorbereiten','einrichten']) {
    assert.equal((await b('/api/passkeys/'+weg,{passwort,code},k.id)).status,403)
  }
  const o=await (await u.browser()('/api/passkeys/anmelden',{},'ohne')).json()
  assert.equal(o.rpId,'mitte.de')
  assert.equal(o.userVerification,'required')
  assert.deepEqual(o.allowCredentials??[],[])
})

test('Ein später Passkey-Vorschlag verdrängt weder Passwort noch App-Code',async t=>{
  const u=await starten(t),kim=await u.konto('Kim')
  const b=u.browser()
  assert.equal((await b('/anmelden',{mail:kim.mail,passwort,weiter:'/os/fragen'})).status,303)
  await u.abfragen(b)
  assert.equal((await b('/zweiter-faktor')).status,200)
  assert.equal((await b('/zweiter-faktor',{passkey:'{}'})).status,401)
  assert.equal((await b('/zweiter-faktor',{code})).headers.get('location'),'/os/fragen')
  assert.equal((await b('/api/stand')).status,200)
})
