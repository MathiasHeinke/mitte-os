import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {testState,testService} from '../apps/staging/iphone-test-service.mjs'

const ios={minimumBuild:1,latestBuild:2,latestVersion:'1.0.1',updateUrl:'https://testflight.apple.com/join/TestTest'}
const env={MITTE_PROBE_DOMAIN:'iphone-test.example.org',MITTE_PROBE_IOS:JSON.stringify(ios),
  MITTE_PROBE_WEITERLEITUNG:randomUUID(),MITTE_PROBE_PUBLIC:randomUUID(),MITTE_PROBE_SECRET:randomUUID(),
  MITTE_PROBE_PORT:'55892',MITTE_PROBE_SOCKET:'/tmp/mitte-probe'}
test('The private iPhone test bench only accepts its own local services and one TestFlight target',()=>{
  const probe=testState(env)
  assert.equal(probe.datenbank.database,'mitte_test_iphone')
  assert.equal(probe.video,undefined)
  const video={MITTE_PROBE_VIDEO_URL:'wss://iphone-test-beispiel.livekit.cloud',MITTE_PROBE_VIDEO_KEY:randomUUID(),
    MITTE_PROBE_VIDEO_SECRET:randomUUID()}
  assert.equal(testState({...env,...video}).video.url,video.MITTE_PROBE_VIDEO_URL)
  for (const different of [{...video,MITTE_PROBE_VIDEO_URL:'wss://anderes-projekt.livekit.cloud'},
    {LIVEKIT_API_SECRET:randomUUID()},{MITTE_PROBE_VIDEO_KEY:'unvollstaendig'},{MITTE_PROBE_DOMAIN:'mitte.de'},{MITTE_PROBE_DOMAIN:'staging.mitte.de'},
    {MITTE_PROBE_DOMAIN:'iphone-test.example.org@mitte.de'},{MITTE_STAGING_DATENBANK:'fremd'},
    {MITTE_PROBE_SOCKET:'db.example.org'},{MITTE_SES_ID:'fremd'},{MITTE_PROBE_WEITERLEITUNG:''},
    {MITTE_PROBE_IOS:JSON.stringify({...ios,updateUrl:'https://apps.apple.com/app/id12345678'})}]) {
    assert.throws(()=>testState({...env,...different}))
  }
})
test('Only the two test names and the intended redirect reach the test service',async t=>{
  const probe=testState(env)
  const rows=['kim@example.org','lea@example.org'].map(mail=>({mail,uid:randomUUID()}))
  const pool={query:async()=>({rows})}
  const signIn={speicher:async options=>{assert.equal(options.einrichten,false);return {}}}
  await assert.rejects(testService(probe,{query:async()=>({rows:[...rows,{mail:'dritte@example.org'}]})},signIn),/fiktiven/)
  const server=await testService(probe,pool,signIn)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const path='http://127.0.0.1:'+server.address().port+'/api/v1/app-config/ios'
  const headers={host:new URL(probe.ursprung).host}
  // Unlike fetch, node:http explicitly allows setting the proxy host.
  const {get}=await import('node:http')
  function read(){
    return new Promise((resolve,reject)=>{
      get(path,{headers},async r=>{
        let content=''
        for await(const part of r) content+=part
        resolve({status:r.statusCode,inhalt: content})
      }).on('error',reject)
    })
  }
  assert.equal((await read()).status,403)
  headers['X-Mitte-Herkunft']=probe.weiterleitung
  const r=await read()
  assert.equal(r.status,200)
  assert.deepEqual(JSON.parse(r.inhalt),ios)
})
