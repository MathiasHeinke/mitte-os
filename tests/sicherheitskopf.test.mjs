import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { lokalerDienst } from '../apps/api/dienst.mjs'
import { dienst } from '../apps/staging/dienst.mjs'
import { sicherheitskopf, mailvorschau } from '../apps/api/sicherheitskopf.mjs'

test('Anmeldung und Arbeitsbereich verwenden dieselben Schutzregeln',async t=>{
  for (const server of [lokalerDienst(':memory:'),dienst({ursprung:'http://127.0.0.1'})]) {
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    t.after(()=>server.close())
    for (const pfad of ['/anmelden','/os/','/api/stand','/api/einladung','/os/mitte.js']) {
      const {headers}=await fetch('http://127.0.0.1:'+server.address().port+pfad,{redirect:'manual'})
      assert.equal(headers.has('Strict-Transport-Security'),false)
      assert.equal(headers.get('Permissions-Policy'),'camera=(), microphone=(), geolocation=(), payment=()')
      assert.equal(headers.get('Cross-Origin-Opener-Policy'),'same-origin')
      assert.equal(headers.get('Cross-Origin-Resource-Policy'),'same-origin')
      assert.equal(headers.get('X-Frame-Options'),'DENY')
      const regeln=headers.get('Content-Security-Policy')
      assert.match(regeln,/frame-ancestors 'none'/)
      assert.match(regeln,/style-src 'self'/)
      assert.doesNotMatch(regeln,/unsafe-inline|youtube/)
    }
  }
})

test('Der öffentliche Film und die Mailvorschau erhalten jeweils die passenden Freigaben',()=>{
  const kopf=new Headers()
  const res={setHeader:(name,wert)=>kopf.set(name,wert)}
  sicherheitskopf(res,'/',true)
  assert.equal(kopf.get('Strict-Transport-Security'),'max-age=31536000')
  assert.match(kopf.get('Content-Security-Policy'),/frame-src https:\/\/www\.youtube-nocookie\.com/)
  sicherheitskopf(res,'/medien/mitte-os.png',true)
  assert.equal(kopf.get('Cross-Origin-Resource-Policy'),'cross-origin')
  sicherheitskopf(res,'/api/bilder/1234567890123456',true)
  assert.equal(kopf.get('Cross-Origin-Resource-Policy'),'same-origin')
  assert.doesNotMatch(kopf.get('Content-Security-Policy'),/youtube|unsafe-inline/)
  mailvorschau(res)
  assert.match(kopf.get('Content-Security-Policy'),/style-src 'self' 'unsafe-inline'; script-src 'none'/)
})
