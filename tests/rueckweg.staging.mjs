import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {pruefumgebung} from './pruefumgebung.mjs'
import {beiAnmeldung,fassung} from '../apps/staging/teilnahme.mjs'

const passwort=randomUUID(),code='123456',nachweis={passwort,code}
const pfad='/api/sicherheit'
async function start(t) {
  const u=await pruefumgebung(t)
  async function person(name,verwaltung) {
    const uid=randomUUID(),mail=name+'@example.org'
    const {rows:[{id}]}=await u.pool.query('INSERT INTO mitte.konto(uid,mail,name,verwaltung,teilnahme) VALUES($1,$2,$3,$4,$5) RETURNING id',[uid,mail,name,verwaltung,beiAnmeldung({meinungen:fassung})])
    u.konten.set(uid,passwort)
    u.faktoren.add(uid)
    async function login() {
      const b=u.browser()
      assert.equal((await b('/anmelden',{mail,passwort})).status,303)
      return b
    }
    const b=await login()
    assert.equal((await b('/zweiter-faktor',{code})).status,303)
    return {b,login,id,mail,tun:(aktion,felder={})=>b(pfad,{aktion,...nachweis,...felder},id)}
  }
  return {...u,person}
}

test('Ersatzcodes sind einmalig. Eine abgebrochene Ersatzeinrichtung gibt keinen Zugang frei',async t=>{
  const u=await start(t),a=await u.person('lea',false)
  assert.equal((await a.tun('codes',{code:'765432'})).status,403)
  const alt=await (await a.tun('codes')).json()
  const {codes}=await (await a.tun('codes')).json()
  assert.equal(new Set(codes).size,8)
  const login=await a.login()
  assert.equal((await login('/zweiter-faktor',{ersatz:alt.codes[1]})).status,401)
  const gast=await a.login()
  const r=await Promise.all([login,gast].map(b=>b('/zweiter-faktor',{ersatz:codes[0]})))
  assert.equal(r.filter(v=>v.status===303).length,1)
  assert.equal((await a.b(pfad)).status,401)
  const neu=await a.login()
  assert.equal((await neu('/zweiter-faktor',{code})).status,401)
  assert.equal((await neu('/zweiter-faktor',{ersatz:codes[0]})).status,401)
  assert.equal((await neu('/zweiter-faktor',{ersatz:codes[1]})).status,303)
  assert.match(await (await neu('/zweiter-faktor')).text(),/Neue App bestätigen/)
  assert.equal((await neu('/zweiter-faktor',{code:'000000'})).status,401)
  assert.match(await (await neu('/zweiter-faktor',{code})).text(),/Neue App aktiviert/)
  assert.equal((await neu(pfad)).status,401)
  assert.equal((await (await a.login())('/zweiter-faktor',{ersatz:codes[2]})).status,401)
  assert.equal((await (await a.login())('/zweiter-faktor',{code})).status,303)
})

test('Gerätewechsel braucht den alten und neuen Code. Bis zuletzt bleibt der Zugang bestehen',async t=>{
  const u=await start(t),a=await u.person('jan',false)
  assert.equal((await a.tun('wechsel',{code:'000000'})).status,403)
  assert.equal((await a.tun('wechsel')).status,200)
  assert.equal((await a.b('/zweiter-faktor',{code:'111111'})).status,401)
  assert.equal((await a.b(pfad)).status,200)
  assert.equal((await a.b('/zweiter-faktor',{code})).status,200)
  assert.equal((await a.b(pfad)).status,401)
})

test('Nur eine andere Verwaltung darf die geprüfte Anfrage freigeben. Der Code geht ans hinterlegte Postfach',async t=>{
  const u=await start(t),a=await u.person('jonas',false),b=await u.person('lea',true)
  const v=await a.login()
  await v('/zweiter-faktor',{hilfe:'ja'})
  const [frage]=(await (await b.b(pfad)).json()).anfragen
  assert.equal(frage.mail,a.mail)
  const f={antrag:frage.antrag,geprueft:true}
  assert.equal((await a.tun('freigeben',f)).status,403)
  assert.equal((await b.tun('freigeben',{...f,geprueft:false})).status,403)
  assert.equal((await b.tun('freigeben',f)).status,200)
  assert.equal((await b.tun('freigeben',f)).status,409)
  const brief=u.post.at(-1)
  assert.equal(brief.mail,a.mail)
  const ersatz=brief.text.match(/(?:[A-F0-9]{8}-){3}[A-F0-9]{8}/)[0]
  assert.equal((await v('/zweiter-faktor',{ersatz})).status,303)
  assert.equal((await v('/zweiter-faktor',{code})).status,200)
})

test('Bei Verwaltungskonten brauchen zwei andere Personen die Freigabe. Abgelaufene Codes bleiben ungültig',async t=>{
  const u=await start(t),a=await u.person('adam',true),b=await u.person('lea',true),c=await u.person('kim',true)
  const v=await a.login()
  await v('/zweiter-faktor',{hilfe:'ja'})
  const {anfragen:[{antrag}]}=await (await b.b(pfad)).json()
  const f={antrag,geprueft:true}
  assert.equal((await a.tun('freigeben',f)).status,403)
  assert.equal((await b.tun('freigeben',f)).status,200)
  assert.equal((await b.tun('freigeben',f)).status,403)
  assert.equal((await c.tun('freigeben',f)).status,200)
  const ersatz=u.post.at(-1).text.match(/(?:[A-F0-9]{8}-){3}[A-F0-9]{8}/)[0]
  await u.pool.query("UPDATE mitte.rueckweg SET bis=now()-interval '1 minute'")
  assert.equal((await v('/zweiter-faktor',{ersatz})).status,401)
})

test('Ohne ausreichende unabhängige Prüfung gibt es keine Freigabe und keinen irreführenden Versandhinweis',async t=>{
  const u=await start(t),a=await u.person('alex',true)
  await u.person('kim',true)
  const v=await a.login()
  assert.match(await (await v('/zweiter-faktor',{hilfe:'ja'})).text(),/zu wenige unabhängige/)
  assert.equal(u.post.length,0)
  assert.equal((await a.b(pfad)).status,200)
})

test('Ablehnung beendet nur die Anfrage und lässt die Anmeldung des Mitglieds unverändert',async t=>{
  const u=await start(t),a=await u.person('lena',false),b=await u.person('jana',true)
  await (await a.login())('/zweiter-faktor',{hilfe:'ja'})
  const {anfragen:[{antrag}]}=await (await b.b(pfad)).json()
  assert.equal((await b.tun('ablehnen',{antrag})).status,200)
  assert.equal((await b.tun('freigeben',{antrag,geprueft:true})).status,409)
  assert.equal(u.post.at(-1).mail,a.mail)
  assert.equal((await a.b(pfad)).status,200)
})
