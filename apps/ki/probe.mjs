import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {Hinweis,pruefe,prozess} from './modelle.mjs'
import {basis,hash,original,web} from './quellen.mjs'

const datei=fileURLToPath(new URL('bild.mjs',import.meta.url))
const wurzel=fileURLToPath(new URL('../../',import.meta.url))
export function aktuell() {
  const jetzt=Object.fromEntries(Object.keys(original).map(n=>[n,web(n)]))
  pruefe(basis===hash(JSON.stringify(jetzt)),'Die Dateien auf dem Rechner haben sich geändert. Starte die lokale App neu.',409)
}

async function prueflauf(programm,args,eingabe,signal,fehler) {
  const env={PATH:'/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin',TMPDIR:tmpdir(),LANG:'de_DE.UTF-8'}
  try {
    const {aus}=await prozess(programm,args,{eingabe,signal,env,ordner:wurzel,zeit:programm===process.execPath?90000:8000,grenze:6000000})
    return aus
  } catch {
    signal.throwIfAborted()
    throw new Hinweis(fehler)
  }
}

export function anwendbar(patch,signal) {
  aktuell()
  // Keine Shell, keine Änderung an Index, Dateien oder Branch.
  return prueflauf('git',['apply','--check','--whitespace=nowarn','-'],patch,signal,
    'Der Patch passt nicht zum aktuellen Quellstand. Bitte neu ansetzen.')
}

export async function bildprobe({neu,patch},ansicht,signal) {
  await anwendbar(patch,signal)
  const aus=await prueflauf(process.execPath,[datei,'--bildprobe'],JSON.stringify({neu,ansicht}),signal,
    'Die Bildprobe wurde abgebrochen. Chrome und gewählte Ansicht prüfen.')
  const r=JSON.parse(aus)
  pruefe(r.daten,r.fehler||'Keine Bilder verfügbar.')
  return r.daten
}
