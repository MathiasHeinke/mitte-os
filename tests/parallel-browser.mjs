// Zwei eigenständige lokale Dienste. Nur die Inferenz und die systemweite
// Zwischenablage werden im Test ersetzt. Kein Konto und kein Abo nötig.
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {lokal} from '../apps/ki/lokal.mjs'
import {katalog} from '../apps/ki/modelle.mjs'
import {original} from '../apps/ki/quellen.mjs'

const datei='navigation.js',zeilen=original[datei].split('\n')
const von=zeilen.findIndex(l=>l.includes("punkt('konto-profil','person','Mein Profil')"))+1
const ordner=mkdtempSync(join(tmpdir(),'mitte-parallel-'))
const fortfahren=Promise.withResolvers(),aktiv=new Set(),fehler=[]
const button=(p,k)=>p.locator('[data-ki="'+k+'"]').first()
const klick=async(p,k)=>{
  await p.waitForSelector('.werkbank:not([aria-busy])')
  await button(p,k).click()
}
const runde=(p,k)=>klick(p,'runde-'+k)
const ruhig=p=>p.waitForSelector('.werkbank:not([aria-busy])')
const modelle={
  async auswahl(online){return katalog.filter(m=>online||m.lokal).map(m=>({...m,bereit:true}))},
  async rufen(id,prompt,signal,art){
    assert.equal(id,'neon')
    assert.equal(art,'kontrolle')
    assert.doesNotMatch(prompt,/Private Notiz/)
    return {text:JSON.stringify({art:'geprueft',text:'Fassung passt.'})}
  }
}
async function instanz(name,titel) {
  return lokal(join(ordner,name),{modelle,codex:async({ordner,signal,prompt})=>{
    assert.ok(prompt.includes('Private Notiz '+name))
    aktiv.add(ordner)
    await fortfahren.promise
    signal.throwIfAborted()
    const inhalt=zeilen[von-1].replace('Mein Profil',titel)
    return {text:JSON.stringify({art:'aenderung',text:'Beschriftung angepasst.',edits:[{datei,von,bis:von,inhalt}]}),
      mcp:true,thread:{id:'lokal-'+name,konto:name,turn:'erster'}}
  }})
}
const links=await instanz('Lea','Profil öffnen'),rechts=await instanz('Robin','Mein Profil bearbeiten')
const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true,timeout:65000})
async function fenster(w,width) {
  const kontext=await browser.newContext({viewport:{width,height:844},locale:'de-DE'})
  const [name,value]=w.profile[0].cookie.split('=')
  await kontext.addCookies([{name,value,url:w.ort,httpOnly:true,sameSite:'Strict'}])
  const p=await kontext.newPage()
  p.setDefaultTimeout(20000)
  p.on('pageerror',e=>fehler.push(e.name))
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async text=>{window.kopiert=text}
  }}))
  await p.goto(w.ort+'/os/aufgabe/profilbild?ki=1')
  await p.waitForSelector('.werkbank textarea')
  return p
}
async function breite(p){
  const passt=await p.evaluate(()=>{
    const a=document.querySelector('.werkbank'),m=document.querySelector('main')
    return document.documentElement.scrollWidth===innerWidth && a.scrollWidth<=a.clientWidth && m.scrollWidth<=m.clientWidth
  })
  assert.equal(passt,true)
}
async function senden(p,name) {
  await p.locator('[name=wunsch]').fill('Private Notiz '+name)
  assert.equal(await p.locator('[name=modell]').inputValue(),'astra')
  await p.locator('[name=wunsch]').press('Control+Enter')
  await button(p,'senden').waitFor()
  await klick(p,'senden')
  await button(p,'stoppen').waitFor()
}
async function teilen(p,name) {
  await runde(p,'freigeben')
  await p.locator('[name=teamtitel]').fill(name)
  await runde(p,'teilen')
  await p.waitForSelector('.team-option')
}
try {
  const a=await fenster(links,1280),b=await fenster(rechts,390)
  await a.locator('[name=wunsch]').fill('Privater Einzelentwurf')
  await runde(a,'liste')
  await runde(a,'neu')
  await a.locator('[name=teamname]').fill('Lea')
  await runde(a,'erstellen')
  await a.waitForSelector('[name=wunsch]')
  assert.equal(await a.locator('[name=wunsch]').inputValue(),'')
  await runde(a,'personen')
  await a.locator('[name=teamgast]').fill('Robin')
  await runde(a,'einladen')
  await ruhig(a)
  const code=await a.evaluate(()=>window.kopiert)
  assert.ok(code?.startsWith('MITTE1.'))
  await runde(b,'liste')
  await runde(b,'beitritt')
  await b.locator('[name=teamcode]').fill(code)
  await runde(b,'beitreten')
  await b.waitForSelector('[name=wunsch]')
  await breite(b)
  // Eine nicht erreichbare Runde darf kein späteres Beitrittsformular
  // durch einen verwaisten Hintergrundabruf verdrängen.
  await runde(b,'liste')
  let versuche=0
  await b.route('**/api/ki',async route=>{
    const daten=route.request().postDataJSON()
    if(daten.op!=='stand') return route.continue()
    versuche++
    return route.fulfill({status:503,json:{fehler:'Test: Gegenstelle offline'}})
  })
  await b.locator('[data-ki^="runde-platz:"]').first().click()
  await b.getByText('Test: Gegenstelle offline').waitFor()
  await runde(b,'beitritt')
  await b.locator('[name=teamcode]').fill('Neuer Versuch')
  await b.unroute('**/api/ki')
  await b.waitForTimeout(4300)
  assert.equal(versuche,1)
  assert.equal(await b.locator('[name=teamcode]').inputValue(),'Neuer Versuch')
  await runde(b,'liste')
  await b.locator('[data-ki^="runde-platz:"]').first().click()
  await b.waitForSelector('[name=wunsch]')
  await runde(a,'mein')
  await Promise.all([senden(a,'Lea'),senden(b,'Robin')])
  assert.equal(aktiv.size,2)
  fortfahren.resolve()
  for(const p of [a,b]) {
    await button(p,'gross').waitFor({timeout:110000})
    await breite(p)
  }
  // Gleiche Identität in zwei Fenstern: eine ausgetauschte Fassung
  // darf nie per bereits geöffnetem Freigabedialog geteilt werden.
  const zweites=await fenster(links,1280)
  await runde(zweites,'liste')
  await zweites.locator('[data-ki^="runde-platz:"]').first().click()
  await button(zweites,'gross').waitFor()
  await runde(a,'freigeben')
  await a.locator('[name=teamtitel]').fill('Nicht teilen')
  await zweites.locator('.ki-verlauf summary').click()
  await klick(zweites,'zuruecklegen')
  await a.getByText(/Fassung geändert. Nichts geteilt/).waitFor()
  assert.equal(await button(a,'runde-teilen').count(),0)
  await zweites.locator('[data-ki^="zurueck:"]').first().click()
  await button(a,'gross').waitFor()
  await zweites.context().close()
  await teilen(a,'Kurz')
  await runde(b,'vergleich')
  await b.waitForSelector('.team-option')
  assert.equal(await b.locator('.team-option').count(),1)
  assert.doesNotMatch(await b.locator('.werkbank').innerText(),/Private Notiz Lea/)
  await runde(b,'mein')
  await teilen(b,'Ausführlich')
  await a.waitForFunction(()=>document.querySelectorAll('.team-option').length===2)
  for(const i of [0,1]) {
    await a.locator('.team-option').nth(i).click()
    await a.waitForFunction(i=>document.querySelectorAll('.team-spalte').length===i,1+i,{timeout:110000})
  }
  await runde(a,'handy')
  await breite(a)
  await a.locator('[data-ki^="runde-uebernahme:"]').first().click()
  await a.locator('[data-ki^="runde-uebernehmen:"]').click()
  await a.waitForSelector('select[name=kontrolle]')
  assert.equal(await a.locator('select[name=kontrolle]').inputValue(),'neon')
  await klick(a,'start')
  await klick(a,'senden')
  await a.locator('[name=teamgrund]').fill('Die zweite Fassung erklärt die Aktion genauer.')
  await klick(a,'bestaetigen')
  await button(a,'export').waitFor()
  await b.locator('.team-status').filter({hasText:'Ausgewählt: Ausführlich'}).first().waitFor()
  assert.ok((await b.locator('.werkbank').innerText()).includes('Die zweite Fassung erklärt die Aktion genauer.'))
  await b.setViewportSize({width:320,height:680})
  await breite(b)
  await runde(a,'personen')
  await a.locator('[data-ki^="runde-widerrufen:"]').first().click()
  await b.locator('.ki-meldung').filter({hasText:'Zugriff'}).waitFor()
  assert.equal(await b.locator('.team-option').count(),0)
  await runde(a,'aus')
  await a.waitForSelector('[name=wunsch]')
  assert.equal(await a.locator('[name=wunsch]').inputValue(),'Privater Einzelentwurf')
  assert.deepEqual(fehler,[])
  console.log('Zwei MITTE-Clients: Einladung, private parallele Arbeit, geteilte Bildprobe, Prüfung, Auswahl und Widerruf bei 1280/390/320 px geprüft.')
} finally {
  fortfahren.resolve()
  await browser.close()
  await Promise.all([links.ende(),rechts.ende()])
}
