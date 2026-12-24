import test from 'node:test'
import assert from 'node:assert/strict'
import weiterleitung from '../apps/staging/weiterleitung.mjs'

const testseite='https://staging.mitte.de'
const aufruf=(url,optionen)=>weiterleitung.fetch(new Request(url,optionen))

test('Die Weiterleitung behält Schutzregeln und entfernt die Serverkennung',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('Test',{headers:{
    'X-Render-Origin-Server':'Render','Rndr-Id':'Test','Strict-Transport-Security':'max-age=31536000'
  }}))
  const {headers}=await aufruf(testseite+'/os/')
  assert.equal(headers.has('X-Render-Origin-Server'),false)
  assert.equal(headers.has('Rndr-Id'),false)
  assert.equal(headers.get('Strict-Transport-Security'),'max-age=31536000')
})

test('Nur versionierte Programmdateien bleiben im Browser und gehen ohne Sitzung an den Dienst',async t=>{
  const cache='private, max-age=31536000, immutable'
  const pfad='/os/speicher.js?v='+'a'.repeat(20)
  const headers={'Cache-Control':cache}
  const besuch=weg=>aufruf(testseite+weg,{headers:{Cookie:'__Host-mitte-test-sitzung='+'b'.repeat(64)}})
  t.mock.method(globalThis,'fetch',async(url,anfrage)=>{
    if (url.endsWith(pfad)) assert.equal(anfrage.headers.has('Cookie'),false)
    return new Response('Inhalt',{headers})
  })
  assert.equal((await besuch(pfad)).headers.get('Cache-Control'),cache)
  for (const weg of ['/os/speicher.js','/os/aufgaben','/api/stand','/api/bilder/123456789abced01?v='+'a'.repeat(20)]) {
    assert.match((await besuch(weg)).headers.get('Cache-Control'),/no-store/)
  }
  headers['Set-Cookie']='test=1'
  assert.match((await besuch(pfad)).headers.get('Cache-Control'),/no-store/)
})

test('Nur die Testseite und deren Sitzung gelangen an den Testdienst',async t=>{
  const sitzung='__Host-mitte-test-sitzung='+'a'.repeat(64)
  const cookie='__Host-mitte-sitzung='+'b'.repeat(64)+'; '+sitzung
  const weiter=t.mock.method(globalThis,'fetch',async (url,optionen)=>{
    assert.equal(url,'https://mitte-os-test-4ghk.onrender.com/api/stand?seit=2')
    assert.equal(optionen.headers.get('Origin'),new URL(url).origin)
    assert.equal(optionen.headers.get('Cookie'),sitzung)
    assert.equal(optionen.headers.get('X-Mitte-Profil'),'1')
    assert.equal(optionen.headers.get('Authorization'),null)
    assert.equal(await new Response(optionen.body).text(),'{}')
    return new Response('{}')
  })
  const schreiben=origin=>({method:'PUT',body:'{}',headers:{cookie,origin,'X-Mitte-Profil':'1',authorization:'Test'}})
  assert.equal((await aufruf('https://mitte.de/api/stand',schreiben(testseite))).status,403)
  assert.equal((await aufruf(testseite+'/api/stand',schreiben('https://mitte.de'))).status,403)
  assert.equal(weiter.mock.callCount(),0)
  const r=await aufruf(testseite+'/api/stand?seit=2',schreiben(testseite))
  assert.equal(r.status,200)
  assert.match(r.headers.get('Cache-Control'),/no-store/)
})

test('Die Weiterleitung hält Anmeldungen auf Staging und fällt bei Fehlern nie auf die Live-Seite zurück',async t=>{
  const headers=new Headers({Location:'/anmelden'})
  headers.append('Set-Cookie','__Host-mitte-test-anmeldung=; Secure; Path=/; Max-Age=0')
  headers.append('Set-Cookie','__Host-mitte-test-sitzung=test; Secure; Path=/; HttpOnly')
  t.mock.method(globalThis,'fetch',async ()=>new Response(null,{status:303,headers}))
  const r=await aufruf(testseite+'/os/')
  assert.equal(r.headers.get('Location'),'/anmelden')
  assert.equal(r.headers.getSetCookie().length,2)
  headers.set('Location','//mitte.de/anmelden')
  assert.equal((await aufruf(testseite+'/os/')).status,503)
})

test('Für den zweiten Faktor gelangen nur die beiden Test-Cookies an den Dienst',async t=>{
  const code='__Host-mitte-test-anmeldung='+'a'.repeat(64)
  const passkey='__Host-mitte-test-passkey='+'b'.repeat(64)
  const fremd='__Host-mitte-passkey='+'c'.repeat(64)
  t.mock.method(globalThis,'fetch',async (ziel,optionen)=>{
    assert.equal(optionen.headers.get('Cookie'),code+'; '+passkey)
    return new Response(null,{status:204})
  })
  const r=await aufruf(testseite+'/zweiter-faktor',{method:'POST',headers:{
    Origin:testseite,Cookie:[code,passkey,fremd].join('; ')
  }})
  assert.equal(r.status,204)
})
