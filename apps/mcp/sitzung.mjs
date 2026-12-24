import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { sitzungsdauer } from '../api/sitzung.mjs'

export const laufzeit=sitzungsdauer*1000

// Eine Meldung, die ein Mensch oder ein Agent ohne Kenntnis des Codes versteht.
export class Hinweis extends Error {}

export function adresse(wert='https://mitte.de') {
  const url=URL.canParse(wert)?new URL(wert):null
  const lokal=['127.0.0.1','localhost','[::1]'].includes(url?.hostname)
  // Die Sitzung darf das Gerät nur verschlüsselt verlassen.
  if (!url || !(url.protocol==='https:' || (url.protocol==='http:' && lokal))) {
    throw new Hinweis('Die Adresse muss mit https:// beginnen. Nur für einen lokalen Dienst ist http://127.0.0.1 erlaubt.')
  }
  return url.origin
}

export function ablage(ursprung,umgebung=process.env) {
  const datei=join(umgebung.XDG_CONFIG_HOME || join(homedir(),'.config'),
    'mitte-os',new URL(ursprung).host.replace(/[^a-z0-9.-]/gi,'_')+'.json')
  return {
    datei,
    // Bei jeder Anfrage neu lesen: Nach einer Anmeldung muss der MCP-Server nicht neu starten.
    lesen() {
      try {
        const sitzung=JSON.parse(readFileSync(datei,'utf8'))
        return sitzung.ursprung===ursprung && sitzung.bis>Date.now() && typeof sitzung.keks==='string'?sitzung:null
      } catch { return null }
    },
    schreiben(sitzung) {
      mkdirSync(dirname(datei),{recursive:true,mode:0o700})
      const neu=datei+'.'+randomUUID()
      writeFileSync(neu,JSON.stringify({ursprung,...sitzung})+'\n',{mode:0o600,flag:'wx'})
      renameSync(neu,datei)
    },
    loeschen() { rmSync(datei,{force:true}) }
  }
}
