import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {arbeitsbereich} from './arbeitsbereich.mjs'

function diskussion() {
  const {ausfuehren,oeffnen}=arbeitsbereich()
  ausfuehren(readFileSync(new URL('../apps/web/speicher.js',import.meta.url),'utf8'))
  oeffnen('frage/kosten?kommentar=2')
  ausfuehren(`
    const navigator={userAgent:'Electron/40'}, speicher=new Map()
    const sessionStorage={getItem:k=>speicher.get(k),setItem:(k,v)=>speicher.set(k,v)}
    const setTimeout=()=>1, clearTimeout=()=>{}
    let geladen=0, sichtbar='', oben=-40
    location.reload=()=>geladen++
    history.state={antwort:3}
    history.replaceState=wert=>history.state=wert
    window.getSelection=()=>({isCollapsed:true})
    document.documentElement={dataset:{oberflaeche:'alt'}}
    document.activeElement=hauptteil
    Object.assign(hauptteil,{scrollTop:570,matches:()=>false,closest:()=>null,
      getBoundingClientRect:()=>({top:60,bottom:640})})
    document.querySelectorAll=()=>[{dataset:{leseziel:'beitrag-4'},getBoundingClientRect:()=>({top:oben,bottom:230})}]
    document.querySelector=s=>s==='#speicherhinweis'||s==='#seite .austausch'||(sichtbar&&s.includes(sichtbar))?{}:null
    const fetch=async()=>({ok:true,status:204,headers:{get:()=>'b'.repeat(20)}})
    letzteAktion=0
  `)
  return ausfuehren
}

test('Desktop übernimmt die Lesestelle genau einmal, auch beim Einstieg über einen Kommentarlink',async()=>{
  const pruefen=diskussion()
  await pruefen('aktualisieren()')
  assert.equal(pruefen('geladen'),0)
  await pruefen('aktualisieren()')
  assert.equal(pruefen('geladen'),1)
  // Nach dem Neuladen liegt derselbe Beitrag wegen einer neuen Zeile weiter unten.
  pruefen('hauptteil.scrollTop=0; oben=622; weiterlesen(lesestelleWechseln(false))')
  assert.equal(pruefen('hauptteil.scrollTop'),662)
  assert.equal(pruefen('history.state.antwort'),3)
  assert.equal(pruefen('lesestelleWechseln(false)'),false)
  await pruefen('aktualisieren()')
  assert.equal(pruefen('geladen'),1)
})

test('Desktop wartet auf die Speicherung und das Ende der Bearbeitung',async()=>{
  const pruefen=diskussion()
  await pruefen('aktualisieren()')
  for (const grund of ['[data-anruf]','[data-umfrage]',':popover-open','video','dialog[open]']) {
    await pruefen(`sichtbar='${grund}'; aktualisieren()`)
    assert.equal(pruefen('geladen'),0,grund)
  }
  await pruefen("sichtbar=''; offen=true; aktualisieren()")
  await pruefen("offen=false; notizen.set('anderes Thema',{wert:'Entwurf'}); aktualisieren()")
  await pruefen("notizen.clear(); document.activeElement={matches:()=>false,closest:()=>null}; aktualisieren()")
  assert.equal(pruefen('geladen'),0)
  await pruefen('document.activeElement=hauptteil; aktualisieren()')
  assert.equal(pruefen('geladen'),1)
})
