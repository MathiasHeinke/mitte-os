import { readFileSync } from 'node:fs'

const bild=new Blob([readFileSync(new URL('../apps/web/medien/favicon.png',import.meta.url))],{type:'image/png'})
export function registrierung(felder) {
  const daten=new FormData()
  for (const [feld,wert] of Object.entries({ort:'Leipzig',foto:bild,...felder})) {
    if (wert!==null) daten.set(feld,wert)
  }
  return daten
}
