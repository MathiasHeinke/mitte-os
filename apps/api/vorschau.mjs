import { Worker } from 'node:worker_threads'
import { fordere } from './vorschlaege.mjs'
import { basis } from '../ki/quellen.mjs'

const wartend=[]
let aktiv=0
async function zeichnen(daten) {
  fordere(wartend.length<12,'Die Vorschau ist ausgelastet. Bitte gleich erneut versuchen.',429)
  if(aktiv>=3) await new Promise(ok=>wartend.push(ok))
  else aktiv++
  try {return await starten(daten)}
  finally {
    const naechste=wartend.shift()
    if(naechste) naechste()
    else aktiv--
  }
}

function starten(daten) {
  const kind=new Worker(new URL('./vorschau-rahmen.mjs',import.meta.url),{
    workerData:daten,env:{},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:96}
  })
  return new Promise((ok,nein)=>{
    let beendet=false
    const ende=inhalt=>{
      if(beendet) return
      beendet=true
      clearTimeout(timer)
      void kind.terminate().then(()=>{
        if(typeof inhalt==='string') ok(inhalt)
        else nein(Object.assign(new Error('Vorschau nicht verfügbar.'),{vorschlag:true,status:400}))
      },nein)
    }
    const timer=setTimeout(()=>ende(),6000)
    kind.once('message',ende)
    kind.once('error',()=>ende())
    kind.once('exit',()=>ende())
  })
}

export const vorschauPfad=/^\/api\/vorschau\/([\w-]{1,120})\/([a-f0-9]{40})$/
export async function vorschau(req,res,url,profil,rufen) {
  const [,id,commit]=vorschauPfad.exec(url.pathname)
  const w=url.searchParams
  fordere(req.method==='GET' && req.headers['sec-fetch-dest']==='iframe' &&
    w.get('konto')===String(profil.id),'Bitte in der Aufgabe öffnen.',403)
  const f=await rufen({id,aktion:'fassung',commit})
  fordere(f.patch && f.basis===basis,'Andere Codebasis. Der Diff bleibt im Verlauf lesbar.',409)
  const seite=await zeichnen({patch:w.has('bisher')?null:f.patch,ansicht:f.ansicht,
    lang:w.has('lang'),foto:!w.has('initialen')})
  // Nach dem Rendern Berechtigung und Sitzung erneut prüfen.
  await rufen({id,aktion:'fassung',commit})
  res.setHeader('X-Frame-Options','SAMEORIGIN')
  res.setHeader('Content-Security-Policy',"sandbox; default-src 'none'; script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; style-src 'unsafe-inline'; img-src data:; font-src data:")
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cache-Control','private, no-store')
  return seite
}
