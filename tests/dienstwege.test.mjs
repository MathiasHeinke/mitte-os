import test from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { once } from 'node:events'
import { dienst } from '../apps/staging/dienst.mjs'

test('Der Dienst prüft die Domain und die passende Herkunft vor der Anmeldung',async t=>{
  const ursprung='https://betrieb.example.org'
  const bisher='https://staging.example.org'
  const server=dienst({ursprung,bisher})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  function anfragen(ziel,origin) {
    return new Promise((resolve,reject)=>{
      const req=request({hostname:'127.0.0.1',port:server.address().port,path:'/anmelden',method:'POST',
        headers:{Host:new URL(ziel).host,...(origin?{Origin:origin}:{})}},res=>{
        res.resume()
        resolve(res.statusCode)
      })
      req.on('error',reject)
      req.end()
    })
  }
  // Ohne eingerichtete Anmeldung folgt auf eine gültige Anfrage die geschlossene Beta.
  assert.equal(await anfragen(ursprung,ursprung),503)
  assert.equal(await anfragen(bisher,bisher),503)
  assert.equal(await anfragen(ursprung,bisher),403)
  assert.equal(await anfragen(bisher,ursprung),403)
  assert.equal(await anfragen(ursprung),403)
  assert.equal(await anfragen('https://fremd.example.org',ursprung),403)
})
