import {spawn} from 'node:child_process'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {homedir,tmpdir,userInfo} from 'node:os'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {lokal} from './lokal.mjs'
import {testanschluss} from './testanschluss.mjs'

const projektprobe=process.argv.includes('--projektprobe')
const ordner=fileURLToPath(new URL(projektprobe?'../../daten/projektprobe/':'../../daten/auftragski/',import.meta.url))
const desktop=fileURLToPath(new URL('../desktop/',import.meta.url))
const electron=createRequire(new URL('../desktop/package.json',import.meta.url))('electron')
const kinder=new Map()

function oeffnen(w,index,ziel=w.ziel) {
  const {ort,profile}=w
  const alt=kinder.get(index)
  if(alt) {
    if(alt.kind.connected) alt.kind.send(ziel)
    return
  }
  const profil=join(ordner,'desktop-'+index)
  mkdirSync(profil,{recursive:true,mode:0o700})
  const datei=join(profil,'einstellungen.json')
  if(!existsSync(datei)) writeFileSync(datei,JSON.stringify({symbol:'6',hinweise:false}),{flag:'wx',mode:0o600})
  const env={HOME:homedir(),USER:userInfo().username,LANG:'de_DE.UTF-8',PATH:'/usr/bin:/bin',TMPDIR:tmpdir(),
    MITTE_TEST_ORT:ort,MITTE_LOKAL_KI:'1'}
  for(const name of ['DISPLAY','WAYLAND_DISPLAY','XDG_RUNTIME_DIR','SystemRoot','APPDATA','LOCALAPPDATA'])
    if(process.env[name]) env[name]=process.env[name]
  const kind=spawn(electron,['--user-data-dir='+profil,desktop],{env,stdio:['pipe','ignore','inherit','ipc']})
  if(!index) kind.on('message',pfad=>{
    if(typeof pfad==='string' && /^aufgabe\/[a-z0-9-]{1,120}$/.test(pfad)) oeffnen(w,1,pfad)
  })
  kind.stdin.on('error',()=>{})
  kind.stdin.end(JSON.stringify({cookie:profile[index].cookie,ziel,zweitprofil:index===1,vorab:process.argv.includes('--vorab')}))
  const fertig=new Promise(ok=>{
    const ende=code=>{
      if(kinder.get(index)?.kind===kind) {
        kinder.delete(index)
        const zweites=kinder.get(1)?.kind
        if(index===0 && zweites?.connected) zweites.send('beenden')
      }
      if(code) process.exitCode=1
      ok()
    }
    kind.on('error',()=>{
      if(!kind.pid) {console.error('Die Desktop-App konnte nicht gestartet werden.');ende(1)}
    })
    kind.on('close',ende)
  })
  kinder.set(index,{kind,fertig})
}

async function start() {
  if(projektprobe && process.argv.includes('--mit-mcp')) throw Error('Die Projektprobe startet ohne MCP.')
  const w=await lokal(ordner,{projektprobe})
  const beenden=()=>{for(const {kind} of kinder.values()) if(kind.connected) kind.send('beenden')}
  process.once('SIGINT',beenden)
  process.once('SIGTERM',beenden)
  let mcp
  try {
    if(process.argv.includes('--mit-mcp')) {
      mcp=await testanschluss(w)
      const pfad=fileURLToPath(new URL('../mcp/start.mjs',import.meta.url))
      console.log('Testprofil Kim Berger · Zugriff nur auf freigegebene Vorschläge in dieser lokalen Sitzung.')
      console.log('MCP-Startbefehl (stdio): node '+JSON.stringify(pfad)+' test '+mcp.pfad)
    }
    console.log('MITTE OS · lokaler Arbeitsbereich. Mit der App beenden. Keine Verbindung zu mitte.de.')
    oeffnen(w,0)
    if(process.argv.includes('--zu-zweit')) oeffnen(w,1)
    while(kinder.size) await Promise.race([...kinder.values()].map(k=>k.fertig))
  } finally {await mcp?.ende();await w.ende()}
}
start().catch(e=>{console.error(e.message);process.exitCode=1})
