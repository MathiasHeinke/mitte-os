// Das Modell darf Code vorschlagen, aber keine Befehle ausführen. Die
// Template-Funktionen laufen in einem eigenen WASM-Heap, ohne Host-Callbacks.
import {readFileSync} from 'node:fs'
import {getQuickJS} from 'quickjs-emscripten'
import {parseFragment,serialize} from 'parse5'
import {web} from './quellen.mjs'
import {Hinweis,pruefe} from './modelle.mjs'

const pfade={menue:'start',aufgabe:'aufgabe/a3',liste:'aufgaben',projekt:'projekt/werkstatt',fragen:'fragen',
  beitrag:'frage/modelle',start:'start',wissen:'wissen/aufgaben',entscheidung:'entscheidung/freigabe',feedback:'feedback'}
const dateien=['beispiele','zugang','lesestand','gemeinsam','bewerbungen','markdown-it/markdown-it.umd.min',
  'beitraege','verweise','persoenlich','start','arbeit','releaseplanung','feedback','befehle','navigation',
  'umfragen','abstimmungen','termine','umfrageanhaenge','bearbeiten',
  'dokumentation','bildzeichen','kanalplan','unterchat','mitte'].map(n=>n+'.js')
const fest=Object.fromEntries(dateien.map(n=>[n,web(n)]))
const vorlauf=`
  const leer={addEventListener(){}}
  const window=leer, document={...leer,querySelector:()=>leer,querySelectorAll:()=>[]}
  const navigator={userAgent:'Electron/Probe'}, location={origin:'https://test.invalid',search:''}
  const history={state:null}, starten=()=>{}, addEventListener=()=>{}
  const matchMedia=()=>({matches:false})
  const Intl={
    ListFormat:class {format(liste){return liste.join(', ')}},
    DateTimeFormat:function(){return {format:()=>'12:00',resolvedOptions:()=>({timeZone:'Europe/Berlin'})}}
  }
  class URLSearchParams {get(){return null} has(){return false}}
  let zaehler=0
  const crypto={randomUUID:()=>String(++zaehler)}
  Date.now=()=>1780000000000
`
const muster=`
  daten=ausgangslage()
  ;({projekte,fragen,aufgaben}=daten)
  const name=lang?'Alexandra von Winterstein-Bergmann':'Lea Sommer'
  kontenLaden(daten,{id:1,name,verwaltung:false},[{konto:1,name,status:'aktiv',foto:mitFoto?'0123456789abcdef':''}])
  vorbereiten()
  const eintrag=findeProjekt('werkstatt')
  aufgaben[2].inhalt='Was muss man beim ersten Besuch erkennen können?'
  aufgaben[2].kommentare.push({zeit:Date.now(),person:name,inhalt:'Ich teste die schmale Ansicht.'})
  const inhalt=seiteBestimmen()
  ansicht==='menue'?profilmenue(profil()):inhalt()
`
const elemente=new Set('a article aside b blockquote br button code div details em fieldset form h1 h2 h3 h4 h5 h6 hr i img input label li main nav ol option p pre section select small span strong summary svg table tbody td textarea th thead time tr ul use'.split(' '))
const attribute=new Set('class id hidden type role disabled checked value selected rows placeholder width height viewBox fill stroke stroke-width stroke-linecap stroke-linejoin aria-label aria-expanded aria-pressed aria-hidden aria-current data-aktion data-profil'.split(' '))

// Nur passive Bausteine für die getrennte Bildprobe oder ein eigenes
// Sandbox-Dokument. Nie als HTML in den angemeldeten Arbeitsbereich setzen.
function saeubern(html,menue,aufklappen) {
  pruefe(html.length<160000,'Vorschau zu groß.')
  const baum=parseFragment(html)
  let rest=3500
  function ebene(e,tiefe) {
    pruefe(tiefe<45 && rest-->0,'Vorschau zu tief verschachtelt.')
    e.childNodes=e.childNodes.filter(k=>{
      if(k.nodeName==='#text') return true
      if(!elemente.has(k.tagName)) return false
      const profil=k.attrs.some(a=>a.name==='id' && a.value==='profilmenue')
      k.attrs=k.attrs.filter(a=>{
        if(profil && menue && a.name==='hidden') return false
        if(k.tagName==='use' && a.name==='href' && /^\/os\/bildzeichen\/hugeicons\.svg#[\w-]+$/.test(a.value)) {
          a.value='#'+a.value.split('#')[1]
          return true
        }
        if(k.tagName==='img' && a.name==='src' && a.value==='/api/bilder/0123456789abcdef') {
          a.value='data:image/webp;base64,'+bild
          return true
        }
        return attribute.has(a.name) && !a.prefix && !/url\s*\(/i.test(a.value)
      })
      ebene(k,tiefe+1)
      return true
    })
  }
  ebene(baum,0)
  if(menue && aufklappen) {
    // Die Aufklappfunktion gehört der Probe, nicht dem vorgeschlagenen Skript.
    const hat=(el,name,wert)=>el.attrs?.some(a=>a.name===name && a.value.split(/\s+/).includes(wert))
    function suchen(el,treffer) {
      for(const kind of el?.childNodes??[]) {
        const gefunden=treffer(kind)?kind:suchen(kind,treffer)
        if(gefunden) return gefunden
      }
    }
    const kopf=suchen(baum,k=>k.tagName==='div' && hat(k,'class','personenwahl'))
    const taste=suchen(kopf,k=>k.tagName==='button' && hat(k,'id','profilknopf'))
    const menuefeld=suchen(kopf,k=>hat(k,'id','profilmenue'))
    pruefe(taste && menuefeld,'Das Profilmenü kann nicht aufgeklappt werden.')
    // Bei einer zusätzlichen Hülle muss summary ein direktes Kind werden.
    if(taste.parentNode!==kopf) {
      const liste=taste.parentNode.childNodes
      liste.splice(liste.indexOf(taste),1)
      taste.parentNode=kopf
      kopf.childNodes.unshift(taste)
    }
    kopf.nodeName=kopf.tagName='details'
    kopf.attrs.push({name:'open',value:''})
    taste.nodeName=taste.tagName='summary'
    taste.attrs=taste.attrs.filter(a=>!['aria-expanded','type','disabled'].includes(a.name))
  }
  return serialize(baum)
}
const bild=readFileSync(new URL('../web/medien/zeichen.webp',import.meta.url)).toString('base64')
export async function zeichnen(quellen,ansicht,lang=false,mitFoto=!lang,aufklappen=false) {
  pruefe(Object.hasOwn(pfade,ansicht),'Unbekannte Ansicht.')
  const vm=await getQuickJS()
  const rt=vm.newRuntime()
  rt.setMemoryLimit(36*1024*1024)
  rt.setMaxStackSize(512*1024)
  const ende=Date.now()+1500
  rt.setInterruptHandler(()=>Date.now()>ende)
  const ctx=rt.newContext()
  function lauf(code,datei,lesen=false) {
    const ergebnis=ctx.evalCode(code,datei)
    if(ergebnis.error) {
      ergebnis.error.dispose()
      throw new Hinweis('Ansicht nicht ausführbar: '+datei+'. Bitte den Entwurf ändern.')
    }
    const wert=ergebnis.value
    try {
      if(lesen) {
        pruefe(ctx.typeof(wert)==='string','Die Ansicht liefert keinen Text.')
        return ctx.getString(wert)
      }
    } finally {wert.dispose()}
  }
  try {
    lauf(vorlauf+'\nconst ansicht='+JSON.stringify(ansicht)+',lang='+JSON.stringify(lang)+',mitFoto='+JSON.stringify(!!mitFoto)+';location.pathname="/os/"+'+JSON.stringify(pfade[ansicht]),'Vorbereitung')
    for(const n of dateien) lauf(quellen[n]??fest[n],n)
    return saeubern(lauf(muster,'Seitenaufbau',true),ansicht==='menue',aufklappen)
  } finally {ctx.dispose();rt.dispose()}
}
