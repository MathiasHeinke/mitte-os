import test from 'node:test'
import assert from 'node:assert/strict'
import {istAppPfad,mobilKonfiguration} from '../apps/staging/mobil.mjs'
import {iosTest} from './iphone.mjs'

test('TestFlight und Livebetrieb akzeptieren nur gültige Versionen und das eigene Apple-Ziel',()=>{
  const live='https://mitte.de',test='https://isoliert.example.org'
  const ios=iosTest(),beta={...ios,updateUrl:'https://testflight.apple.com/join/TestTest'}
  assert.deepEqual(mobilKonfiguration(ios,live),ios)
  assert.deepEqual(mobilKonfiguration(beta,test),beta)
  for (const falsche of [{minimumBuild:0},{minimumBuild:3},{latestBuild:'3'},{latestBuild:3.1},{latestVersion:'1.x'},
    {updateUrl:'https://apps.apple.com.example.org/app/id123'},{updateUrl:'https://apps.apple.com@app.example.org/app/id123'},
    {updateUrl:'http://apps.apple.com/app/id123'},{kanal:'beta'},beta]) {
    assert.throws(()=>mobilKonfiguration({...ios,...falsche},live))
  }
  assert.throws(()=>mobilKonfiguration(ios,test))
  for (const ort of ['https://staging.mitte.de','https://staging.mitte.de:443','https://mitte.de@beispiel.org',
    'https://staging.mitte.de/pfad','http://isoliert.example.org']) {
    assert.throws(()=>mobilKonfiguration(beta,ort))
  }
})

test('Die API-Ausnahme für Geräte betrifft weder Webanfragen noch Browserfreigabe und Rückweg',()=>{
  for (const pfad of ['/api/v1/auth/token','/api/v1/tasks','/api/v1/app-config/ios']) assert.ok(istAppPfad(pfad))
  for (const pfad of ['/api/stand','/mcp','/api/v1/auth/authorize','/api/v1/auth/callback','/os/iphone/abc']) {
    assert.equal(istAppPfad(pfad),false)
  }
})
