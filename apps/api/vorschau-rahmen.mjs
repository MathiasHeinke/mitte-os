// Dieser Worker verarbeitet nur die freigegebene Oberfläche und Beispieldaten.
// Er hat keine Sitzung, keine Arbeitsaufträge, keine Umgebung des Dienstes.
import { parentPort, workerData } from 'node:worker_threads'
import { zeichnen } from '../ki/ansicht.mjs'
import { original, fremdeFassung, web } from '../ki/quellen.mjs'

const {patch,ansicht,lang,foto}=workerData
const stand=patch?fremdeFassung(patch).neu:original
const html=await zeichnen(stand,ansicht,lang,foto,true)
const stil=Array.from(web('index.html').matchAll(/href="\/os\/([\w-]+\.css)"/g),m=>stand[m[1]]??web(m[1])).join('\n')
  .replaceAll('url("medien/geist.woff2")','local(Arial)')
if(/<\/style|@import\b/i.test(stil)) throw Error('Unpassende Stilregel.')
const symbole=web('bildzeichen/hugeicons.svg').replace('<svg ','<svg style="display:none" ')
// Native Aufklappfunktion statt JavaScript des Vorschlags. Menüeinträge sind
// im Test nicht mit einem echten Konto verbunden.
const menue=ansicht==='menue'
const inhalt=menue?html:'<main><div id="seite">'+html+'</div></main>'
parentPort.postMessage(`<!doctype html><html lang="de"><head><meta charset="utf-8">
  <title>Vorschau mit Beispieldaten</title><style>${stil}
  body{display:block;min-width:0}main{height:100vh}
  ${menue?`body{background:var(--links);display:grid;grid-template:none;align-items:end;justify-items:center;padding:8px}
    details.personenwahl{display:block;width:min(236px,100%);margin:0}
    details.personenwahl:not([open]) #profilmenue{display:none}
    summary#profilknopf{display:flex;align-items:center;gap:8px;cursor:pointer;list-style:none}
    summary#profilknopf::-webkit-details-marker{display:none}`:''}
  </style></head><body>${symbole}${inhalt}</body></html>`)
