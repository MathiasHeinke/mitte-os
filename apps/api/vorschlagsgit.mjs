// Pro Aufgabe ein vollständiges Git-Bundle. Es wandert mit der Datenbank:
// kein beschreibbares Projekt-Checkout, kein gemeinsamer Index, kein Remote.
import { execFile } from 'node:child_process'
import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { original, basis } from '../ki/quellen.mjs'

const umgebung={
  PATH:process.env.PATH, SystemRoot:process.env.SystemRoot, LANG:'C',
  GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',
  GIT_CONFIG_NOSYSTEM:'1', GIT_TERMINAL_PROMPT:'0', GIT_ALLOW_PROTOCOL:''
}
const grenze=6*1024*1024
const ablehnen=()=>Object.assign(new Error('Git konnte die Fassung nicht sichern.'),{status:503,vorschlag:true})
function git(cwd,args,eingabe) {
  return new Promise((ok,nein)=>{
    const prozess=execFile('git',args,{cwd,env:umgebung,encoding:'buffer',timeout:12000,
      windowsHide:true,maxBuffer:grenze},(fehler,ausgabe)=>fehler?nein(ablehnen()):ok(ausgabe))
    prozess.stdin?.on('error',()=>{})
    prozess.stdin?.end(eingabe)
  })
}

// Nur eigene, feste Pfade und Referenzen. Nutztext steht ausschließlich in
// längenkodierten Nutzdaten, nie in einem Befehl, einer Option oder einem Pfad.
const daten=s=>'data '+Buffer.byteLength(s)+'\n'+s+'\n'
const datei=(pfad,s)=>'M 100644 inline '+pfad+'\n'+daten(s)
function eintrag(ref,eltern,wer,zeit,grund,files) {
  return 'commit refs/heads/'+ref+'\ncommitter '+wer+' '+Math.floor(zeit/1000)+' +0000\n'+
    daten(grund+'\n')+(eltern?'from '+eltern+'\n':'')+files+'\n'
}
function quellen(stand) {
  return Object.keys(original).map(n=>datei('apps/web/'+n,stand[n])).join('')
}
const oid=/^[0-9a-f]{40}$/
const zweig=n=>'vorschlag-'+n

async function mitDepot(alt,verlauf,arbeit) {
  // Git erzeugt und prüft selbst Commits, Bäume und Blobs. Nur dieses
  // kurzlebige, von Git angelegte Depot wird freigegeben, nie ein Nutzerpfad.
  const depot=await mkdtempDisposable(join(tmpdir(),'mitte-version-'))
  const aufruf=(args,eingabe)=>git(depot.path,args,eingabe)
  try {
    await aufruf(['init','--bare','--template=','--object-format=sha1','--initial-branch=ausgang','--quiet'])
    if(alt) {
      // Eingabe ausschließlich aus der eigenen Ablage; kein Bundle-Upload.
      const refs=await aufruf(['bundle','unbundle','-'],Buffer.from(alt,'base64'))
      const zeilen=refs.toString().trim().split('\n').filter(l=>!l.endsWith(' HEAD'))
      const erwartet=new Map([['ausgang',verlauf.ausgang]])
      for(const v of verlauf.fassungen) erwartet.set(zweig(v.zweig),v.commit)
      const setzen=zeilen.map(l=>{
        const [id,ref]=l.split(' ')
        const name=ref?.replace(/^refs\/heads\//,'')
        if(!oid.test(id) || erwartet.get(name)!==id || ref!=='refs/heads/'+name) throw ablehnen()
        erwartet.delete(name)
        return 'create '+ref+' '+id+'\n'
      })
      if(erwartet.size) throw ablehnen()
      await aufruf(['update-ref','--stdin'],setzen.join(''))
    }
    return await arbeit(aufruf)
  } finally {await depot.remove()}
}

export function dateiLesen(paket,verlauf,commit,datei) {
  if(!paket || !oid.test(commit) || !Object.hasOwn(original,datei)) throw ablehnen()
  return mitDepot(paket,verlauf,async aufruf=>
    (await aufruf(['cat-file','blob',commit+':apps/web/'+datei])).toString('utf8'))
}

export function versionSchreiben(alt,verlauf,auftrag,f,stand) {
  return mitDepot(alt,verlauf,async aufruf=>{
    const lesen=async ref=>(await aufruf(['rev-parse','--verify','refs/heads/'+ref])).toString().trim()
    const importieren=inhalt=>aufruf(['fast-import','--quiet','--done'],inhalt+'done\n')
    const aufgabe='# '+auftrag.titel+'\n\n'+auftrag.inhalt+'\n'
    if(!alt || verlauf.basis!==basis) {
      if(verlauf.ausgang) (verlauf.quellstaende??=[]).push({commit:verlauf.ausgang,basis:verlauf.basis})
      const start=eintrag('ausgang',verlauf.ausgang,'MITTE OS <basis@mitte.invalid>',f.zeit,
        'Ausgangsstand der Aufgabe '+auftrag.id,quellen(original)+datei('MITTE/Aufgabe.md',aufgabe))
      await importieren(start)
      verlauf.ausgang=await lesen('ausgang')
      verlauf.basis=basis
    }
    const eltern=f.von||verlauf.ausgang
    if(!oid.test(eltern)||!Number.isSafeInteger(f.zweig)||!Number.isSafeInteger(f.autor)) throw ablehnen()
    const ref=zweig(f.zweig), absender='MITTE '+f.autor+' <mitglied-'+f.autor+'@mitte.invalid>'
    const text='# '+f.titel+'\n\n'+f.inhalt+'\n\nAnsicht: '+f.ansicht+'\n'
    await importieren(eintrag(ref,eltern,absender,f.zeit,
      f.titel+'\n\nVorschlag '+f.zweig+', Fassung '+f.nummer+' · '+auftrag.id,
      quellen(stand)+datei('MITTE/Aufgabe.md',aufgabe)+datei('MITTE/Vorschlag.md',text)))
    const commit=await lesen(ref)
    if(!oid.test(commit)) throw ablehnen()
    const paket=await aufruf(['bundle','create','-','HEAD','--branches'])
    if(!paket.length || paket.length>=grenze) throw ablehnen()
    return {commit,eltern,paket:paket.toString('base64')}
  })
}
