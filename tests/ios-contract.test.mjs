import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, readdirSync} from 'node:fs'
import test from 'node:test'
import worker from '../apps/staging/redirect.mjs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const contract=JSON.parse(read('docs/api/ios-v1.yaml'))
const id='11111111-2222-4333-8444-555555555555'
test('The Swift client is reproducible from the checked-in contract',()=>{
  execFileSync(process.execPath,['apps/ios/tools/client.mjs','--pruefen'],{cwd:new URL('../',import.meta.url)})
  const identifiers=new Set()
  for (const [route,methods] of Object.entries(contract.paths)) {
    for (const [method,operation] of Object.entries(methods)) {
      assert(!identifiers.has(operation.operationId))
      identifiers.add(operation.operationId)
      assert.equal(!!operation.requestBody,method!=='get')
      assert.equal(operation.security?.length===0,['/app-config/ios','/auth/token','/auth/revoke'].includes(route))
      const has=name=>operation.parameters.some(p=>p.$ref==='#/components/parameters/'+name)
      assert.equal(has('Build'),!['/app-config/ios','/auth/revoke'].includes(route))
      assert.equal(has('Vorgang'),method!=='get' && /^\/(tasks|messages|discussions)/.test(route))
      assert(operation.responses.default)
    }
  }
  for (const [ref] of JSON.stringify(contract).matchAll(/#\/components\/\w+\/\w+/g)) {
    assert(ref.split('/').slice(1).reduce((o,k)=>o[k],contract),ref)
  }
})

test('All iPhone operations pass through the local worker without browser cookies',async t=>{
  const calls=[]
  t.mock.method(globalThis,'fetch',async (url,{headers,method})=>{
    calls.push({pfad:new URL(url).pathname,method,headers})
    return new Response(null,{status:204,headers:{'Set-Cookie':'Test=1'}})
  })
  for (const [template,methods] of Object.entries(contract.paths)) {
    const path='/api/v1'+template.replace('{id}',template.startsWith('/media/')?'0123456789abcdef':id)
    const url='https://staging.mitte.de'+path
    for (const requestMethod of Object.keys(methods)) {
      const method=requestMethod.toUpperCase()
      const headers={'X-Mitte-Build':'120',Authorization:'Bearer Test','Idempotency-Key':id,
        Cookie:'__Host-mitte-test-sitzung='+'a'.repeat(64),'X-Mitte-Profil':'Test'}
      const reply=await worker.fetch(new Request(url,{method,headers}))
      assert.equal(reply.status,204,method+' '+path)
      assert.equal(reply.headers.get('Cache-Control'),'private, no-store')
      assert.equal(reply.headers.get('Set-Cookie'),null)
      const next=calls.pop()
      assert.equal(next.pfad,path)
      assert.equal(next.method,method)
      for (const key of ['Authorization','X-Mitte-Build','Idempotency-Key']) assert.equal(next.headers.get(key),headers[key])
      for (const key of ['Cookie','X-Mitte-Profil']) assert.equal(next.headers.get(key),null)
    }
    assert.equal((await worker.fetch(new Request(url,{method:'DELETE'}))).status,404)
    assert.equal(calls.length,0)
  }
})

test('The iPhone archive only uses mitte.de and contains no local accounts or demo files',()=>{
  const project=read('apps/ios/Mitte.xcodeproj/project.pbxproj')
  assert.equal(project.match(/MITTE_NETWORK = NO;/g)?.length,1)
  assert.equal(project.match(/MITTE_NETWORK = YES;/g)?.length,1)
  assert.equal(project.match(/MITTE_SERVICE = "mitte.de";/g)?.length,2)
  assert(!project.includes('DEVELOPMENT_TEAM'))
  const files=readdirSync(new URL('../apps/ios/Mitte/',import.meta.url),{recursive:true})
  for (const file of files) {
    assert.doesNotMatch(file,/Testdaten|Testbereich|Teilhabe.imageset|Kim.imageset/)
    if (file.endsWith('.swift')) assert.doesNotMatch(read('apps/ios/Mitte/'+file),/demoStarten|istDemo|Beispieldaten|Testbereich|iphone-test\./)
  }
  assert.match(read('apps/ios/Info.plist'),/UIUserInterfaceStyle<\/key>\s*<string>Light<\/string>/)
  for(const name of ['AppIcon','GipfelMitSchrift','Abendrot','Lichtkante','Gipfel']) {
    const catalog='apps/ios/Mitte/Media.xcassets/'+name+'.appiconset/'
    const entry=JSON.parse(read(catalog+'Contents.json')).images.find(b=>b.size==='1024x1024')
    const image=readFileSync(new URL('../'+catalog+entry.filename,import.meta.url))
    assert.equal(image.readUInt32BE(16),1024)
    assert.equal(image.readUInt32BE(20),1024)
    assert.equal(image[25],2,'RGB ohne Alphakanal')
    assert(project.includes(name))
  }
})
