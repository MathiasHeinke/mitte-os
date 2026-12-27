// Nur der Modellvorschlag ist vorgegeben. Die App, der zweite MCP-Prozess,
// Git, Sitzungen und die isolierte Menüprobe laufen wie im lokalen Client.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtemp } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { lokal } from '../apps/ki/lokal.mjs'
import { testanschluss } from '../apps/ki/testanschluss.mjs'
import { original } from '../apps/ki/quellen.mjs'
import { katalog } from '../apps/ki/modelle.mjs'

const ordner=await mkdtemp(join(tmpdir(),'mitte-vorschlag-'))
const datei='navigation.js',zeilen=original[datei].split('\n')
const von=zeilen.findIndex(z=>z.includes('id="profilmenue" aria-label="Profil"'))+1
assert.ok(von>0)
const kopf='      <div class="profilkopf">'+
  '${bild(konto.name)}<span>${text(konto.name)}</span></div>'
let laeufe=0
const w=await lokal(ordner,{
  modelle:{
    auswahl:async()=>katalog.map(m=>({...m,bereit:m.id==='astra'})),
    rufen:async()=>assert.fail('Keine echte Inferenz in der Prüfung.')
  },
  codex:async({prompt})=>{
    laeufe++
    assert.ok(prompt.includes('Profilbild'))
    if(laeufe===3) {
      assert.ok(prompt.includes('profilkopf'))
      return {text:JSON.stringify({art:'aenderung',text:'Titel normal.',edits:[
        {datei,von:von+1,bis:von+1,inhalt:kopf.replace('<span>','<span class="profilname">')}]}),mcp:true}
    }
    if(laeufe===2) {
      assert.ok(prompt.includes('profilkopf'))
      return {text:JSON.stringify({art:'aenderung',text:'Titel überarbeitet.',edits:[
        {datei,von:von+1,bis:von+1,inhalt:kopf.replace('<span>','<strong>').replace('</span>','</strong>')}]}),mcp:true}
    }
    return {text:JSON.stringify({art:'aenderung',text:'Bild und Name.',edits:[
      {datei,von,bis:von,inhalt:zeilen[von-1]+'\n'+kopf}]}),mcp:true}
  }
})
const fehler=[]
const anschluss=await testanschluss(w)
const client=new Client({name:'mitte-test',version:'1'})
const start=fileURLToPath(new URL('../apps/mcp/start.mjs',import.meta.url))
const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true,timeout:65000})
const id='MIT-16'
const ruf=(name,werte={})=>client.callTool({name,arguments:{id,...werte}})
async function frage(name,werte) {
  const r=await ruf(name,werte)
  assert.ok(!r.isError,r.content[0].text.slice(0,200))
  return JSON.parse(r.content[0].text)
}
async function seite(i,width) {
  const kontext=await browser.newContext({viewport:{width,height:844},locale:'de-DE'})
  const [name,value]=w.profile[i].cookie.split('=')
  await kontext.addCookies([{name,value,url:w.ort,httpOnly:true,sameSite:'Strict'}])
  const p=await kontext.newPage()
  p.setDefaultTimeout(28000)
  p.on('pageerror',e=>fehler.push(e.name+': '+e.message.slice(0,100)))
  p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==w.ort) fehler.push('Externer Abruf')})
  p.on('response',r=>{if(r.status()>=400) fehler.push(new URL(r.url()).pathname.split('/').slice(0,3).join('/')+' '+r.status())})
  await p.goto(w.ort+'/os/aufgabe/profilbild')
  return p
}
const knopf=(p,name)=>p.getByRole('button',{name,exact:true})
async function sicht(p,name) {
  await p.evaluate(()=>document.fonts.ready)
  const masse=await p.evaluate(()=>{
    const z=document.querySelector('dialog[open]')||document.querySelector('.vorschlaege')
    return [document.documentElement.scrollWidth-innerWidth,z.scrollWidth-z.clientWidth,getComputedStyle(z).fontSynthesisWeight]
  })
  assert.deepEqual(masse,[0,0,'none'],name)
  if(process.env.MITTE_PRUEFBILDER)
    await p.screenshot({path:join(process.env.MITTE_PRUEFBILDER,name+'.png')})
}

try {
  await client.connect(new StdioClientTransport({command:process.execPath,args:[start,'test',anschluss.pfad]}))
  const werkzeuge=(await client.listTools()).tools.map(w=>w.name).sort()
  assert.deepEqual(werkzeuge,['fassung_kommentieren','fassung_lesen','vorschlaege_lesen','vorschlag_einreichen','vorschlag_quelltext'])
  assert.ok((await ruf('vorschlaege_lesen')).isError)
  const a=await seite(0,1280)
  const bereich=a.locator('.vorschlaege')
  await knopf(a,'Vorschlag machen').waitFor()
  await sicht(a,'01-Aufgabe')
  await knopf(a,'Einladen').press('Enter')
  const dialog=a.locator('.vorschlagsdialog')
  assert.equal(await dialog.locator('input[type=search]').evaluate(k=>k===document.activeElement),true)
  await a.keyboard.press('Escape')
  await dialog.waitFor({state:'detached'})
  assert.equal(await knopf(a,'Einladen').evaluate(b=>b===document.activeElement),true)
  await knopf(a,'Einladen').press('Enter')
  await dialog.getByLabel('Kim Berger').check()
  await sicht(a,'02-Einladen')
  await knopf(dialog,'Einladen').click()
  await dialog.waitFor({state:'detached'})
  const erste=await frage('vorschlaege_lesen')
  assert.equal(erste.mitglieder.length,2)
  // Eine alte lokale Übergabe hat keinen Zugriff auf die neue private Ablage.
  const privat=async(i,daten)=>{
    const {id,cookie}=w.profile[i]
    return fetch(w.ort+'/api/ki',{method:'POST',
      headers:{cookie,origin:w.ort,'Content-Type':'application/json','X-Mitte-Profil':String(id)},
      body:JSON.stringify({seite:'aufgabe',art:'entwurf',id:'profilbild',...daten})})
  }
  assert.ok((await privat(0,{aktion:'teilen',version:0,ziel:w.profile[1].id})).ok)
  assert.equal((await privat(1,{aktion:'stand',git:true})).status,403)
  assert.equal((await privat(0,{aktion:'teilen',git:true,version:0,ziel:w.profile[1].id})).status,403)
  await knopf(a,'Vorschlag machen').click()
  await knopf(dialog,'Mit KI entwerfen').click()
  const ki=a.locator('.werkbank')
  await ki.locator('[name=wunsch]').fill('Nur für Alex: Bild links, Name rechts.')
  await ki.locator('select[name=modell]').selectOption('astra')
  await knopf(ki,'Eingabe prüfen').click()
  assert.equal(laeufe,0)
  await knopf(ki,'An OpenAI senden').click()
  await knopf(ki,'Als Vorschlag teilen').waitFor({timeout:110000})
  assert.equal(laeufe,1)
  const vorab=await (await privat(1,{aktion:'stand'})).json()
  assert.ok(!vorab.entwurf && !vorab.letzte)
  await knopf(ki,'Als Vorschlag teilen').click()
  await dialog.getByLabel('Titel',{exact:true}).fill('Kompakt')
  await dialog.getByLabel('Was ändert sich?').fill('Bild und Name über dem Menü.')
  await sicht(a,'03-Teilen')
  await knopf(dialog,'Vorschlag teilen').click()
  await dialog.waitFor({state:'detached'})
  await bereich.locator('iframe').waitFor()
  const f=await frage('vorschlaege_lesen')
  assert.equal(f.fassungen.length,1)
  const commit=f.fassungen[0].commit
  const stand=await frage('fassung_lesen',{commit})
  assert.ok(stand.patch.includes('profilkopf'))
  assert.ok(!JSON.stringify(stand).includes('Nur für Alex'))
  const rahmen=a.frameLocator('.v-bilder iframe').first()
  await rahmen.locator('#profilmenue .profilkopf img').waitFor()
  await bereich.locator('.v-rahmen>span').waitFor({state:'hidden'})
  assert.equal(await bereich.locator('iframe').getAttribute('sandbox'),'')
  await rahmen.locator('#profilknopf').click()
  assert.equal(await rahmen.locator('#profilmenue').isVisible(),false)
  await a.getByLabel('Handy',{exact:true}).check()
  assert.equal(await rahmen.locator('#profilmenue').isVisible(),false)
  await a.getByLabel('Handy',{exact:true}).uncheck()
  await rahmen.locator('#profilknopf').press('Enter')
  await rahmen.locator('#profilmenue').waitFor()
  await a.getByLabel('Langer Name').check()
  await a.getByLabel('Ohne Foto').check()
  await rahmen.locator('#profilmenue .profilkopf').filter({hasText:'Alexandra von Winterstein-Bergmann'}).waitFor()
  assert.equal(await rahmen.locator('.profilkopf .person').innerText(),'AV')
  await a.locator('select[name=vergleich]').selectOption('bisher')
  await a.frameLocator('.v-bilder iframe').nth(1).locator('.profilkopf').waitFor()
  await sicht(a,'04-Vergleich')
  const eingabe=bereich.locator('textarea[name=antwort]')
  await eingabe.fill('Ungesendete eigene Anmerkung')
  await frage('fassung_kommentieren',{commit,stand:f.stand,inhalt:'Auf dem Handy passt der Name.',vorgang:randomUUID()})
  await bereich.getByText('Auf dem Handy passt der Name.',{exact:true}).waitFor()
  assert.equal(await eingabe.inputValue(),'Ungesendete eigene Anmerkung')
  await eingabe.fill('Danke für den Test!')
  await knopf(bereich,'Kommentieren').click()
  await bereich.getByText('Danke für den Test!',{exact:true}).waitFor()
  assert.equal((await frage('fassung_lesen',{commit})).kommentare.length,2)
  const zweite=await frage('vorschlag_einreichen',{von:commit,stand:f.stand,
    vorgang:randomUUID(),titel:'Mit Trennlinie',inhalt:'Trennung zu den Einstellungen.',
    gegen:'ausgang',patch:stand.patch.replace(kopf,kopf+'<hr>')})
  assert.equal(zweite.eltern,commit)
  // Eine andere Person teilt eine Variante. Eine offene Anmerkung gehört
  // weiterhin zu ihrem Commit und darf keinen zweiten Klick verlangen.
  await eingabe.fill('Diese Anmerkung gilt der ersten Fassung.')
  await bereich.getByText('Aktualisieren',{exact:true}).waitFor()
  await knopf(bereich,'Kommentieren').click()
  await bereich.getByText('Diese Anmerkung gilt der ersten Fassung.',{exact:true}).waitFor()
  assert.equal((await frage('fassung_lesen',{commit})).kommentare.length,3)
  const b=await seite(1,390)
  await b.goto(zweite.link)
  await b.locator('.vorschlaege h2').filter({hasText:'Mit Trennlinie'}).waitFor()
  await b.frameLocator('.v-bilder iframe').first().locator('#profilmenue hr').waitFor()
  assert.equal(await b.locator('.v-kommentare article').count(),0)
  assert.equal(await knopf(b,'Auswählen').count(),0)
  await sicht(b,'05-Gast')
  await knopf(b,'Weiterbearbeiten').click()
  assert.equal(await knopf(b,'Mit KI entwerfen').count(),0)
  await b.keyboard.press('Escape')
  await b.locator('select[name=fassung]').selectOption(commit)
  await knopf(b,'Eigene Variante').click()
  assert.equal(await knopf(b,'Mit KI entwerfen').count(),0)
  await b.keyboard.press('Escape')
  await b.locator('select[name=fassung]').selectOption(zweite.commit)
  await b.frameLocator('.v-bilder iframe').first().locator('#profilmenue hr').waitFor()
  for(const width of [320,375,390,768,1280,1440,1920]) {
    await b.setViewportSize({width,height:844})
    await sicht(b,'Probe-'+width)
  }
  await knopf(bereich,'Alle Vorschläge').click()
  await bereich.locator('.v-titel').filter({hasText:'Mit Trennlinie'}).click()
  await knopf(bereich,'Auswählen').click()
  await dialog.locator('textarea').fill('Der Name ist von den Aktionen getrennt.')
  await a.keyboard.press('Escape')
  await dialog.waitFor({state:'detached'})
  await knopf(bereich,'Auswählen').click()
  assert.equal(await dialog.locator('textarea').inputValue(),'Der Name ist von den Aktionen getrennt.')
  await knopf(dialog,'Auswählen').click()
  await bereich.getByText('Der Name ist von den Aktionen getrennt.',{exact:true}).waitFor()
  assert.equal((await frage('vorschlaege_lesen')).auswahl[0].commit,zweite.commit)
  await knopf(bereich,'Vorschlag machen').waitFor()
  await bereich.scrollIntoViewIfNeeded()
  await sicht(a,'06-Auswahl')
  await bereich.getByText('Export',{exact:true}).click()
  const download=a.waitForEvent('download')
  await knopf(bereich,'Git-Paket laden').click()
  assert.ok((await download).suggestedFilename().endsWith('.bundle'))
  // Ein KI-Entwurf wird auch nach dem Neustart auf dem gewählten Zweig
  // geteilt und verändert weder andere Varianten noch die alte Auswahl.
  await bereich.locator('.v-titel').filter({hasText:'Kompakt'}).click()
  await knopf(bereich,'Weiterbearbeiten').click()
  await knopf(dialog,'Mit KI entwerfen').click()
  await knopf(dialog,'Neu ansetzen').click()
  await dialog.waitFor({state:'detached',timeout:110000})
  await a.reload()
  await knopf(a,'Vorschlag machen').click()
  await knopf(dialog,'Mit KI entwerfen').click()
  await knopf(dialog,'Privaten Entwurf öffnen').click()
  await ki.locator('[name=wunsch]').waitFor()
  assert.equal(await knopf(ki,'Als Vorschlag teilen').count(),0)
  const importiert=await (await privat(0,{aktion:'stand',git:true})).json()
  const abgewiesen=await privat(0,{aktion:'git-teilen',git:true,version:importiert.version,kennung:importiert.entwurf.kennung,
    abgabe:{stand:f.stand,vorgang:randomUUID(),titel:'Unbearbeitete Kopie',inhalt:'Nicht teilen.'}})
  assert.equal(abgewiesen.status,409)
  await ki.locator('[name=wunsch]').fill('Bitte den Namen im Profilkopf betonen.')
  await ki.locator('select[name=modell]').selectOption('astra')
  await knopf(ki,'Eingabe prüfen').click()
  await knopf(ki,'An OpenAI senden').click()
  await knopf(ki,'Als Vorschlag teilen').waitFor({timeout:110000})
  assert.equal(laeufe,2)
  await a.reload()
  await knopf(a,'Vorschlag machen').click()
  await knopf(dialog,'Mit KI entwerfen').click()
  await knopf(dialog,'Privaten Entwurf öffnen').click()
  await knopf(ki,'Als Vorschlag teilen').click()
  await dialog.getByLabel('Was ändert sich?').fill('Den Namen stärker hervorheben.')
  await knopf(dialog,'Vorschlag teilen').click()
  await dialog.waitFor({state:'detached'})
  const ergebnis=await frage('vorschlaege_lesen')
  const letzte=ergebnis.fassungen.at(-1)
  assert.equal(letzte.zweig,f.fassungen[0].zweig)
  assert.equal(letzte.nummer,2)
  assert.equal(letzte.eltern,commit)
  assert.equal(letzte.kommentare,0)
  assert.equal(ergebnis.auswahl.at(-1).commit,zweite.commit)
  assert.equal((await frage('fassung_lesen',{commit})).kommentare.length,3)
  await a.reload()
  await knopf(a,'Vorschlag machen').click()
  await knopf(dialog,'Mit KI entwerfen').click()
  await knopf(dialog,'Privaten Entwurf öffnen').click()
  await ki.locator('[name=wunsch]').fill('Bitte die normale Darstellung verwenden.')
  await ki.locator('select[name=modell]').selectOption('astra')
  await knopf(ki,'Eingabe prüfen').click()
  await knopf(ki,'An OpenAI senden').click()
  await knopf(ki,'Als Vorschlag teilen').waitFor({timeout:110000})
  await knopf(ki,'Als Vorschlag teilen').click()
  await dialog.getByLabel('Was ändert sich?').fill('Der Name bleibt normal.')
  await knopf(dialog,'Vorschlag teilen').click()
  await dialog.waitFor({state:'detached'})
  const dritte=(await frage('vorschlaege_lesen')).fassungen.at(-1)
  assert.equal(dritte.nummer,3)
  assert.equal(dritte.zweig,letzte.zweig)
  assert.equal(dritte.eltern,letzte.commit)
  const vorabFenster=await a.context().newPage()
  await vorabFenster.goto(w.ort+'/os/aufgabe/profilbild?ki=1')
  await vorabFenster.getByText('Geteilt mit Kim Berger',{exact:true}).waitFor()
  assert.equal(await vorabFenster.locator('.werkbank .ki-entwurf').count(),0)
  await vorabFenster.evaluate(()=>{history.pushState(null,'','/os/aufgabe/profilbild');wechselSeite()})
  await vorabFenster.locator('.werkbank').waitFor({state:'hidden'})
  await knopf(vorabFenster,'Vorschlag machen').click()
  await knopf(vorabFenster,'Mit KI entwerfen').click()
  await knopf(vorabFenster,'Privaten Entwurf öffnen').click()
  await vorabFenster.locator('.werkbank textarea').waitFor()
  await vorabFenster.close()
  const privatDanach=await (await privat(0,{aktion:'stand',git:true})).json()
  assert.equal(privatDanach.entwurf.gitVon,dritte.commit)
  await knopf(bereich,'Alle Vorschläge').click()
  await bereich.locator('.v-werkzeuge summary').first().click()
  await knopf(bereich,'Zugang beenden').click()
  await knopf(dialog,'Zugang beenden').click()
  await dialog.waitFor({state:'detached'})
  assert.ok((await ruf('fassung_lesen',{commit})).isError)
  await b.locator('.vorschlaege').waitFor({state:'hidden',timeout:18000})
  assert.deepEqual(fehler,[])
  console.log('MIT-16: App → Git → externer MCP → App, Menüprobe, Kommentar, Variante, Auswahl und Widerruf geprüft.')
} catch(e) {
  console.error('Beobachtete Fehler:',fehler)
  if(process.env.MITTE_PRUEFBILDER) for(const [i,p] of browser.contexts().flatMap(c=>c.pages()).entries())
    await p.screenshot({path:join(process.env.MITTE_PRUEFBILDER,'Fehler-'+i+'.png')}).catch(()=>{})
  throw e
} finally {
  await browser.close()
  await client.close()
  await anschluss.ende()
  await w.ende()
}
