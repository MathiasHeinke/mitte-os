// Aufruf über npm run test:ki. Kein echtes Abo erforderlich; für reproduzierbare
// Grenzfälle wird nur die Inferenz ersetzt. MITTE, Rechte, Git und Bildprobe laufen.
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {lokal} from '../apps/ki/lokal.mjs'
import {katalog,Hinweis} from '../apps/ki/modelle.mjs'
import {original} from '../apps/ki/quellen.mjs'

const ordner=mkdtempSync(join(tmpdir(),'mitte-ki-browser-'))
const datei='navigation.js'
const zeilen=original[datei].split('\n')
const von=zeilen.findIndex(l=>l.includes("punkt('konto-profil','person','Mein Profil')"))+1
const edit={datei,von,bis:von,inhalt:zeilen[von-1].replace('Mein Profil','Profil bearbeiten')}
const aufrufe=[],fehler=[]
const modelle={
  async auswahl(online) {return katalog.filter(m=>online||m.lokal).map(m=>({...m,bereit:true}))},
  async rufen(modell,prompt,signal,art) {
    aufrufe.push({modell,art})
    if(prompt.includes('Bitte warten')) return new Promise((ok,nein)=>signal.addEventListener('abort',()=>nein(signal.reason),{once:true}))
    if(prompt.includes('Fehlerfall')) throw new Hinweis('Das Modell ist belegt.')
    if(art==='frage') return {text:JSON.stringify({art:'antwort',text:'Antwort <b>als Text</b>'})}
    if(art==='kontrolle') return {text:JSON.stringify({art:'geprueft',text:'Beschriftung geprüft.'})}
    return {text:JSON.stringify({art:'aenderung',text:'Profil umbenannt.',edits:[edit]})}
  }
}
const w=await lokal(ordner,{modelle})
const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true,timeout:60000})
const aktion=(p,k)=>p.locator('[data-ki="'+k+'"]')
async function fenster(i,width) {
  const kontext=await browser.newContext({viewport:{width,height:844},locale:'de-DE'})
  const [name,value]=w.profile[i].cookie.split('=')
  await kontext.addCookies([{name,value,url:w.ort,httpOnly:true,sameSite:'Strict'}])
  const p=await kontext.newPage()
  p.setDefaultTimeout(16000)
  p.on('pageerror',e=>fehler.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url()) && new URL(r.url()).origin!==w.ort) fehler.push('Externer Aufruf')})
  await p.goto(w.ort+'/os/aufgabe/profilbild?ki=1')
  return p
}
async function breite(p,width) {
  const masse=await p.evaluate(()=>{
    const a=document.querySelector('.werkbank'),m=document.querySelector('main')
    return [innerWidth,document.documentElement.scrollWidth,m.scrollWidth<=m.clientWidth,a.scrollWidth<=a.clientWidth]
  })
  assert.deepEqual(masse,[width,width,true,true])
}
try {
  const eigentuemer=w.profile[0]
  const headers={'X-Mitte-Profil':String(eigentuemer.id),'Content-Type':'application/json',Origin:w.ort,cookie:eigentuemer.cookie}
  for(const [abweichung,status] of [[{cookie:''},401],[{Origin:'http://fremd.invalid'},403],[{'X-Mitte-Profil':'8'},401],[{'Content-Type':'text/plain'},415]]) {
    const r=await fetch(w.ort+'/api/ki',{method:'POST',headers:{...headers,...abweichung},body:'{}'})
    assert.equal(r.status,status)
  }
  const stand=async()=>await (await fetch(w.ort+'/api/stand',{headers})).text()
  const ausgangsstand=JSON.parse(await stand())
  const p=await fenster(0,1280),g=await fenster(1,390)
  // Der reguläre App-Hinweis schreibt einmalig eine persönliche Einstellung.
  // Nur diese Änderung zulassen, danach weiterhin den gesamten Stand vergleichen.
  await p.locator('#apphinweis').waitFor({state:'attached'})
  const alt=await stand()
  assert.deepEqual(JSON.parse(alt),{...ausgangsstand,profil:{...ausgangsstand.profil,
    persoenlich:{apphinweise:['desktop'],stand:1}}})
  const feld=p.locator('.werkbank textarea')
  await feld.waitFor()
  await breite(p,1280)
  await breite(g,390)
  for(const seite of [p,g]) {
    assert.equal(await seite.locator('.ki-kopf strong').evaluate(el=>getComputedStyle(el).fontSynthesisWeight),'none')
    assert.equal(await seite.locator('select[name=release]').count(),1)
  }
  await feld.fill('Fehlerfall')
  await feld.press('Control+Enter')
  await p.locator('.ki-meldung').filter({hasText:'Das Modell ist belegt.'}).waitFor()
  assert.equal(await feld.inputValue(),'Fehlerfall')
  await feld.fill('Bitte warten')
  await aktion(p,'start').click()
  await aktion(p,'stoppen').click()
  await p.locator('.ki-meldung').filter({hasText:'Angehalten'}).waitFor()
  assert.equal(await feld.inputValue(),'Bitte warten')
  await feld.fill('Nur die Beschriftung.')
  await p.locator('[name=modell]').selectOption('astra')
  await aktion(p,'start').click()
  await aktion(p,'senden').waitFor()
  assert.equal(aufrufe.length,2)
  await p.keyboard.press('Escape')
  assert.equal(await feld.inputValue(),'Nur die Beschriftung.')
  await p.locator('.ki-teilen summary').click()
  await aktion(p,'teilen').click()
  await aktion(p,'uebergeben').click()
  await aktion(g,'uebernehmen').click()
  await g.locator('.werkbank [name=modell]').waitFor()
  assert.equal(await g.locator('.werkbank [name=modell] option[value=astra]').count(),0)
  // Nur die abgeschickte Anweisung kann bewusst übernommen werden.
  const uebernommen=g.locator('.werkbank textarea')
  assert.equal(await uebernommen.inputValue(),'')
  assert.notEqual(await aktion(g,'start').textContent(),'Neu starten')
  await aktion(g,'anliegen').click()
  assert.equal(await uebernommen.inputValue(),'Bitte warten')
  await uebernommen.fill('Nur die Beschriftung.')
  await aktion(g,'start').click()
  await aktion(g,'gross').or(g.locator('.ki-meldung:not([hidden])')).first().waitFor({timeout:100000})
  assert.equal(await g.locator('.ki-meldung').textContent(),'')
  assert.equal(await aktion(g,'schmal').getAttribute('aria-pressed'),'true')
  await breite(g,390)
  await aktion(g,'vorher').click()
  await aktion(g,'gross').click()
  await g.locator('.ki-gross').waitFor()
  await g.keyboard.press('Escape')
  await aktion(g,'nachher').click()
  await aktion(g,'uebergeben').click()
  await aktion(p,'uebernehmen').click()
  await p.locator('.werkbank [name=kontrolle]').selectOption('neon')
  await aktion(p,'start').click()
  await p.locator('.ki-vorversand summary').click()
  assert.match(await p.locator('.ki-vorversand pre').innerText(),/Profil bearbeiten/)
  await aktion(p,'senden').click()
  await aktion(p,'bestaetigen').click()
  await aktion(p,'export').waitFor()
  await breite(p,1280)
  if(!await p.locator('.ki-teilen').evaluate(e=>e.open)) await p.locator('.ki-teilen summary').click()
  await aktion(p,'widerrufen').click()
  await g.getByText(/Für die gemeinsame Bearbeitung/).waitFor()
  assert.equal(await g.locator('.ki-entwurf').count(),0)
  await aktion(p,'modus').click()
  await feld.fill('Was ist das Ziel?')
  await feld.press('Control+Enter')
  await p.locator('.ki-antwort').waitFor()
  assert.equal(await p.locator('.ki-antwort b').count(),0)
  assert.equal(aufrufe.length,5)
  assert.equal(await stand(),alt)
  await p.goto(w.ort+'/os/projekt/plattform')
  await aktion(p,'oeffnen').click()
  await feld.waitFor()
  assert.equal(await feld.getAttribute('aria-label'),'Frage')
  await p.goto(w.ort+'/os/nachrichten')
  await p.waitForSelector('body[data-seite=nachrichten]')
  assert.equal(await p.locator('.werkbank').count(),0)
  assert.deepEqual(fehler,[])
  console.log('KI: Rechte, Fehler, Stopp, Tastatur, 1280/390, Bildprobe, zwei Sitzungen, Rückgabe und privater Fragemodus geprüft.')
} finally {await browser.close();await w.ende()}
