import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import worker from '../apps/staging/weiterleitung.mjs'

const lesen=pfad=>readFileSync(new URL('../'+pfad,import.meta.url),'utf8')
const vertrag=JSON.parse(lesen('dokumentation/api/ios-v1.yaml'))
const id='11111111-2222-4333-8444-555555555555'
test('Der Swift-Client ist aus dem eingecheckten Vertrag reproduzierbar',()=>{
  execFileSync(process.execPath,['apps/ios/werkzeuge/client.mjs','--pruefen'],{cwd:new URL('../',import.meta.url)})
  const kennungen=new Set()
  for (const [weg,methoden] of Object.entries(vertrag.paths)) {
    for (const [methode,operation] of Object.entries(methoden)) {
      assert(!kennungen.has(operation.operationId))
      kennungen.add(operation.operationId)
      assert.equal(!!operation.requestBody,methode!=='get')
      assert.equal(operation.security?.length===0,['/app-config/ios','/auth/token','/auth/revoke'].includes(weg))
      const hat=name=>operation.parameters.some(p=>p.$ref==='#/components/parameters/'+name)
      assert.equal(hat('Build'),!['/app-config/ios','/auth/revoke'].includes(weg))
      assert.equal(hat('Vorgang'),methode!=='get' && /^\/(tasks|messages|discussions)/.test(weg))
      assert(operation.responses.default)
    }
  }
  for (const [ref] of JSON.stringify(vertrag).matchAll(/#\/components\/\w+\/\w+/g)) {
    assert(ref.split('/').slice(1).reduce((o,k)=>o[k],vertrag),ref)
  }
})

test('Alle iPhone-Operationen passieren den lokalen Worker ohne Browser-Cookies',async t=>{
  const aufrufe=[]
  t.mock.method(globalThis,'fetch',async (url,{headers,method})=>{
    aufrufe.push({pfad:new URL(url).pathname,method,headers})
    return new Response(null,{status:204,headers:{'Set-Cookie':'Test=1'}})
  })
  for (const [vorlage,methoden] of Object.entries(vertrag.paths)) {
    const pfad='/api/v1'+vorlage.replace('{id}',vorlage.startsWith('/media/')?'0123456789abcdef':id)
    const url='https://staging.mitte.de'+pfad
    for (const methode of Object.keys(methoden)) {
      const method=methode.toUpperCase()
      const headers={'X-Mitte-Build':'120',Authorization:'Bearer Test','Idempotency-Key':id,
        Cookie:'__Host-mitte-test-sitzung='+'a'.repeat(64),'X-Mitte-Profil':'Test'}
      const antwort=await worker.fetch(new Request(url,{method,headers}))
      assert.equal(antwort.status,204,method+' '+pfad)
      assert.equal(antwort.headers.get('Cache-Control'),'private, no-store')
      assert.equal(antwort.headers.get('Set-Cookie'),null)
      const weiter=aufrufe.pop()
      assert.equal(weiter.pfad,pfad)
      assert.equal(weiter.method,method)
      for (const key of ['Authorization','X-Mitte-Build','Idempotency-Key']) assert.equal(weiter.headers.get(key),headers[key])
      for (const key of ['Cookie','X-Mitte-Profil']) assert.equal(weiter.headers.get(key),null)
    }
    assert.equal((await worker.fetch(new Request(url,{method:'DELETE'}))).status,404)
    assert.equal(aufrufe.length,0)
  }
})

test('Prüfbuild und Testdaten sind unabhängig vom Dienst',()=>{
  const projekt=lesen('apps/ios/Mitte.xcodeproj/project.pbxproj')
  assert.equal(projekt.match(/MITTE_NETZ = NEIN;/g)?.length,2)
  assert(!projekt.includes('DEVELOPMENT_TEAM'))
  const testbereich=lesen('apps/ios/Mitte/Testbereich.swift')
  assert.doesNotMatch(testbereich,/URLSession|Schluesselbund|LiveKit|https:\/\//)
  const daten=JSON.parse(lesen('apps/ios/Mitte/Testdaten.json'))
  const aufgabe=daten.tasks.find(t=>t.nummer===108)
  assert.equal(aufgabe.status,'offen')
  assert.equal(aufgabe.person,daten.members[0].name)
  assert(daten.tasks.some(t=>!t.person))
  const meine=daten.tasks.filter(t=>t.person===aufgabe.person && ['offen','arbeit'].includes(t.status))
  assert.deepEqual(meine.slice(0,3).map(t=>String(t.nummer).length),[2,3,4])
  assert(meine[2].titel.length>50)
  for (const typ of ['tasks','messages','discussions','events','members','teams','projects','documents','decisions']) {
    assert(daten[typ].length>0)
    assert.equal(new Set(daten[typ].map(e=>e.id)).size,daten[typ].length)
  }
  for(const [name,objekt] of [['Aufgabe',aufgabe],['Nachricht',daten.messages[0]],['Frage',daten.discussions[0]]]) {
    for(const feld of vertrag.components.schemas[name].required) assert(feld in objekt,name+'.'+feld)
  }
})
