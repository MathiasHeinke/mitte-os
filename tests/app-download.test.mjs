import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {generateKeyPairSync,sign} from 'node:crypto'
import {appDownloads} from '../apps/api/app-download.mjs'
import {verzeichnis} from '../apps/desktop/aktualisierung.cjs'
import {kanal,liste} from '../apps/desktop/windows-beta.cjs'
import {lokalerDienst} from '../apps/api/dienst.mjs'
import {dienst} from '../apps/staging/dienst.mjs'

const basis='https://github.com/christianreber/mitte-os/releases/download/'
const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
const schluessel=publicKey.export({format:'der',type:'spki'}).toString('base64')
const paket={sha512:Buffer.alloc(64,7).toString('base64'),size:123}
function beta(nr) {
  const inhalt=JSON.stringify({kanal,version:'1.2.'+nr,mitteVersion:'1.2.0.'+nr,beta:nr,x64:paket,arm64:paket})
  return JSON.stringify({inhalt,signatur:sign('sha256',Buffer.from(inhalt),privateKey).toString('base64')})
}
function freigabe(chip,nr) {
  const releaseName='1.2.0.'+nr
  const path=basis+'windows-v'+releaseName+'/Mitte-'+releaseName+'-'+chip+'.exe'
  return JSON.stringify({version:'1.2.'+nr,releaseName,path,files:[{url:path,...paket}],sha512:paket.sha512})
}

async function start(t,lesen) {
  const download=appDownloads(lesen,schluessel)
  const server=createServer((req,res)=>download(req.url,req.method,res))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  return (ziel,method='GET')=>fetch('http://127.0.0.1:'+server.address().port+'/os/download/'+ziel,{method,redirect:'manual'})
}

test('Die gleichen vier Links folgen den Update-Listen und wechseln gemeinsam zum signierten Windows-Installer',async t=>{
  let nr,anfragen=0,zeit=0
  t.mock.method(Date,'now',()=>zeit)
  const laden=await start(t,url=>{
    anfragen++
    if (url===liste) return beta(nr)
    for (const chip of ['arm64','x64']) {
      if (url===basis+'mac-aktuell/mitte-mac-'+chip+'.json') {
        return JSON.stringify(verzeichnis('1.2.'+nr,chip,'a'.repeat(64),100,'1.2.0.'+nr))
      }
      if (url===basis+'windows-aktuell/windows-'+chip+'.yml') return nr<4?null:freigabe(chip,nr)
    }
    throw new Error('Unbekannte Quelle')
  })
  for (nr=2;nr<=5;nr++) {
    zeit+=31000
    const version='1.2.0.'+nr
    const stand=await Promise.all([laden('stand'),laden('stand')])
    for (const r of stand) assert.deepEqual(await r.json(),{mac:version,windows:{version,beta:nr<4}})
    for (const chip of ['arm64','x64']) {
      const mac=await laden('mac-'+chip)
      assert.match(mac.headers.get('cache-control'),/no-store/)
      const pc=await laden('windows-'+chip)
      const ziel=basis+'windows-v'+version+(nr<4?'-beta.'+nr:'')+'/Mitte-'+version+'-'+chip+'.exe'
      assert.ok((await pc.text()).includes('content="0;url='+ziel+'"'))
      assert.ok((await mac.text()).includes('content="0;url='+basis+'mac-v'+version+'/Mitte-'+version+'-'+chip+'.dmg"'))
    }
    const starter=await laden('windows')
    if (nr<4) assert.equal(starter.status,404)
    else assert.ok((await starter.text()).includes(basis+'windows-v'+version+'/Mitte-Installieren.exe'))
  }
  assert.equal(anfragen,18,'Gleichzeitige und wiederholte Abrufe verwenden dieselben Listen')
  nr=2
  zeit+=31000
  assert.equal((await laden('windows-x64')).status,503,'Kein Rückfall in eine Beta bei fehlendem Freigabekanal')
})

test('Unvollständige, fremde und manipulierte Ziele werden abgewiesen. Der Mac bleibt unabhängig verfügbar.',async t=>{
  for (const fehler of ['Signatur','Fehlende Liste','Widerspruch','Fremdes Ziel','Netzfehler']) {
    const laden=await start(t,url=>{
      if (url===liste) return beta(2).replace('1.2.0.2','1.2.0.9')
      if (url.includes('/mac-aktuell/')) return JSON.stringify(verzeichnis('1.2.3','arm64','a'.repeat(64),1))
      if (fehler==='Netzfehler') throw new Error('Unterbrochen')
      if (fehler==='Signatur') return null
      if (url.endsWith('x64.yml')) return freigabe('x64',3)
      if (fehler==='Fehlende Liste') return null
      if (fehler==='Widerspruch') return freigabe('arm64',4)
      return freigabe('arm64',3).replaceAll(basis,'https://fremd.example.org/')
    })
    for (const ziel of ['windows-x64','windows-arm64','mac-x64']) {
      const r=await laden(ziel)
      assert.equal(r.status,503,fehler)
      assert.doesNotMatch(await r.text(),/refresh|https:|Signatur|Unterbrochen/)
    }
    assert.equal((await laden('mac-arm64','HEAD')).status,200)
  }
})

test('Nach einer unterbrochenen Verbindung kann der Download erneut starten',async t=>{
  let zeit=0
  t.mock.method(Date,'now',()=>zeit)
  const laden=await start(t,()=>{
    if (!zeit) throw new Error('Unterbrochen')
    return JSON.stringify(verzeichnis('2.3.4','x64','a'.repeat(64),100))
  })
  const r=await laden('mac-x64')
  assert.equal(r.status,503)
  assert.ok((await r.text()).includes('href="/os/download/mac-x64"'))
  zeit=3100
  assert.ok((await (await laden('mac-x64')).text()).includes('Mitte-2.3.4-x64.dmg'))
})

test('Unbekannte Links und Schreibversuche lösen keine Abfrage aus',async t=>{
  let anfragen=0
  const laden=await start(t,()=>anfragen++)
  for (const weg of ['mac','windows-ia32','mac-arm64.zip','windows-x64/extra','mac-%22']) {
    assert.equal((await laden(weg)).status,404)
  }
  assert.equal((await laden('mac-x64','POST')).status,405)
  assert.equal(anfragen,0)
})

test('Öffentlicher Download ohne Sitzung gibt keine Cookies oder Wunschziele an GitHub weiter',async t=>{
  const aufruf=globalThis.fetch
  let quelle
  t.mock.method(globalThis,'fetch',async (url,optionen)=>{
    quelle=url.split('?')[0]
    assert.equal(optionen.headers,undefined)
    return Response.json(verzeichnis('1.2.3','x64','a'.repeat(64),1))
  })
  for (const server of [lokalerDienst(':memory:'),dienst({ursprung:'http://127.0.0.1:12345',testbetrieb:true})]) {
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    t.after(()=>server.close())
    quelle=null
    const r=await aufruf('http://127.0.0.1:'+server.address().port+'/os/download/mac-x64?ziel=https://fremd.example.org',
      {headers:{Cookie:'probe=x'}})
    assert.equal(quelle,basis+'mac-aktuell/mitte-mac-x64.json')
    assert.equal(r.status,200)
    assert.equal(r.headers.get('set-cookie'),null)
    assert.doesNotMatch(await r.text(),/fremd|probe=x/)
  }
})
