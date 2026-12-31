import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {pruefstand,pruefdienst} from '../apps/staging/iphone-pruefdienst.mjs'

const ios={minimumBuild:1,latestBuild:2,latestVersion:'1.0.1',updateUrl:'https://testflight.apple.com/join/TestTest'}
const env={MITTE_PROBE_DOMAIN:'iphone-test.example.org',MITTE_PROBE_IOS:JSON.stringify(ios),
  MITTE_PROBE_WEITERLEITUNG:randomUUID(),MITTE_PROBE_PUBLIC:randomUUID(),MITTE_PROBE_SECRET:randomUUID(),
  MITTE_PROBE_PORT:'55892',MITTE_PROBE_SOCKET:'/tmp/mitte-probe'}
test('Der private iPhone-Prüfstand akzeptiert nur eigene lokale Dienste und ein TestFlight-Ziel',()=>{
  const probe=pruefstand(env)
  assert.equal(probe.datenbank.database,'mitte_test_iphone')
  assert.equal(probe.video,undefined)
  const video={MITTE_PROBE_VIDEO_URL:'wss://iphone-test-beispiel.livekit.cloud',MITTE_PROBE_VIDEO_KEY:randomUUID(),
    MITTE_PROBE_VIDEO_SECRET:randomUUID()}
  assert.equal(pruefstand({...env,...video}).video.url,video.MITTE_PROBE_VIDEO_URL)
  for (const anders of [{...video,MITTE_PROBE_VIDEO_URL:'wss://anderes-projekt.livekit.cloud'},
    {LIVEKIT_API_SECRET:randomUUID()},{MITTE_PROBE_VIDEO_KEY:'unvollstaendig'},{MITTE_PROBE_DOMAIN:'mitte.de'},{MITTE_PROBE_DOMAIN:'staging.mitte.de'},
    {MITTE_PROBE_DOMAIN:'iphone-test.example.org@mitte.de'},{MITTE_STAGING_DATENBANK:'fremd'},
    {MITTE_PROBE_SOCKET:'db.example.org'},{MITTE_SES_ID:'fremd'},{MITTE_PROBE_WEITERLEITUNG:''},
    {MITTE_PROBE_IOS:JSON.stringify({...ios,updateUrl:'https://apps.apple.com/app/id12345678'})}]) {
    assert.throws(()=>pruefstand({...env,...anders}))
  }
})
test('Nur die zwei Prüfnamen und die vorgesehene Weiterleitung gelangen zum Testdienst',async t=>{
  const probe=pruefstand(env)
  const rows=['kim@example.org','lea@example.org'].map(mail=>({mail,uid:randomUUID()}))
  const pool={query:async()=>({rows})}
  const anmeldung={speicher:async optionen=>{assert.equal(optionen.einrichten,false);return {}}}
  await assert.rejects(pruefdienst(probe,{query:async()=>({rows:[...rows,{mail:'dritte@example.org'}]})},anmeldung),/fiktiven/)
  const server=await pruefdienst(probe,pool,anmeldung)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const pfad='http://127.0.0.1:'+server.address().port+'/api/v1/app-config/ios'
  const headers={host:new URL(probe.ursprung).host}
  // node:http lässt im Gegensatz zu fetch die Angabe des Proxy-Hosts ausdrücklich zu.
  const {get}=await import('node:http')
  function lesen(){
    return new Promise((resolve,reject)=>{
      get(pfad,{headers},async r=>{
        let inhalt=''
        for await(const teil of r) inhalt+=teil
        resolve({status:r.statusCode,inhalt})
      }).on('error',reject)
    })
  }
  assert.equal((await lesen()).status,403)
  headers['X-Mitte-Herkunft']=probe.weiterleitung
  const r=await lesen()
  assert.equal(r.status,200)
  assert.deepEqual(JSON.parse(r.inhalt),ios)
})
