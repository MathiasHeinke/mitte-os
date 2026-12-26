// Getrennte, ausgehende Verbindungen verweigernde Bildprobe. Der Browser
// bekommt keinen ausführbaren Vorschlag und kein Konto, die App nur PNG.
import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import {zeichnen} from './ansicht.mjs'
import {web,original,ansichten} from './quellen.mjs'
import {pruefe} from './modelle.mjs'

const stile=Array.from(web('index.html').matchAll(/href="\/os\/([\w-]+\.css)"/g),m=>m[1])
const schrift=readFileSync(new URL('../web/medien/geist.woff2',import.meta.url)).toString('base64')
const symbole=web('bildzeichen/hugeicons.svg').replace('<svg ','<svg style="display:none" ')
const zustand={aufgabe:'aufgabe',liste:'aufgaben',menue:'start',beitrag:'frage'}
async function seite(quellen,ansicht,schmal) {
  const html=await zeichnen(quellen,ansicht,schmal)
  const css=stile.map(n=>quellen[n]??web(n)).join('\n')
    .replace('medien/geist.woff2','data:font/woff2;base64,'+schrift)
  pruefe(!/<\/style/i.test(css),'Ungültige Stilvorlage.')
  const menue=ansicht==='menue'
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <style>${css}
    *{transition:none!important;animation:none!important}
    body{display:block;overflow:hidden}
    main{height:100vh}
    ${menue?`body{display:grid;grid-template:none;place-items:center;background:var(--links)}
      .personenwahl{display:flex;width:${schmal?212:248}px;margin-top:262px;flex-shrink:0}`:''}
    </style></head>
    <body data-seite="${zustand[ansicht]||ansicht}">${symbole}
    ${menue?html:`<main><div id="seite">${html}</div></main>`}</body></html>`
}

export async function bilder(neu,ansicht,signal) {
  pruefe(Object.hasOwn(ansichten,ansicht),'Unbekannte Ansicht.')
  const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true,handleSIGTERM:!signal,timeout:60000,
    args:['--disable-background-networking','--disable-extensions']})
  const anhalten=()=>{browser.close().catch(()=>{})}
  signal?.addEventListener('abort',anhalten,{once:true})
  try {
    signal?.throwIfAborted()
    const kontext=await browser.newContext({javaScriptEnabled:false,offline:true,serviceWorkers:'block',
      acceptDownloads:false,reducedMotion:'reduce'})
    await kontext.route('**/*',r=>r.abort())
    const p=await kontext.newPage()
    p.setDefaultTimeout(9000)
    const ergebnis={}
    for(const schmal of [false,true]) {
      const typ=schmal?'schmal':'breit'
      const menue=ansicht==='menue'
      await p.setViewportSize(menue?{width:schmal?305:356,height:434}:{width:schmal?375:980,height:635})
      for(const [name,q] of [['vorher',original],['nachher',neu]]) {
        const html=await seite(q,ansicht,schmal)
        await p.setContent(html,{waitUntil:'load'})
        const sichtbar=p.locator(menue?'#profilmenue':'main > #seite')
        await sichtbar.waitFor({state:'visible'})
        const text=(await sichtbar.innerText()).trim()
        pruefe(text,'Die Vorschau ist leer.')
        const passt=await sichtbar.evaluate(e=>e.scrollWidth<=e.clientWidth+1)
        pruefe(passt || name==='vorher','Seitlicher Überlauf in der Vorschau ('+typ+').')
        if(menue) {
          for(const [aktion,titel] of [['konto-abmelden','Abmelden'],['konto-profil','Mein Profil']]) {
            const knopf=sichtbar.locator('[data-aktion='+aktion+']')
            const b=await knopf.boundingBox()
            const {width,height}=p.viewportSize()
            pruefe(b && b.x>=0 && b.y>=0 && b.x+b.width<=width && b.y+b.height<=height && await knopf.isVisible(),
              titel+' ist nicht mehr erreichbar.')
          }
        }
        const png=await p.screenshot({type:'png'})
        pruefe(png.length<900000,'Vorschau zu groß.')
        ergebnis[typ+name]=png.toString('base64')
      }
    }
    return ergebnis
  } finally {signal?.removeEventListener('abort',anhalten);await browser.close()}
}

// Der Prozess hat ausschließlich seine Standardeingabe als Auftragskanal.
if(process.argv[2]==='--bildprobe') {
  const abbruch=new AbortController()
  process.once('SIGTERM',()=>abbruch.abort())
  try {
    const teile=[]
    for await(const teil of process.stdin) teile.push(teil)
    const {neu,ansicht}=JSON.parse(Buffer.concat(teile).toString())
    const daten=await bilder(neu,ansicht,abbruch.signal)
    process.stdout.write(JSON.stringify({daten}))
  } catch(e) {
    process.stdout.write(JSON.stringify({fehler:e.name==='Error' && e.status?e.message:'Darstellung nicht prüfbar. Chrome und gewählte Ansicht prüfen.'}))
  }
}
