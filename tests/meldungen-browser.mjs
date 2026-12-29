import { pruefumgebung } from './pruefumgebung.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const ende=[],fehler=[]
const u=await pruefumgebung({after:fn=>ende.push(fn)},4383)
const browser=await chromium.launch({channel:'chrome',headless:true})
const passwort=randomUUID()

async function anmelden(name,verwaltung=false) {
  const uid=randomUUID(),mail=name.toLowerCase()+'@example.org'
  u.konten.set(uid,passwort)
  await u.pool.query('INSERT INTO mitte.konto(mail,name,uid,verwaltung) VALUES ($1,$2,$3,$4)',[mail,name,uid,verwaltung])
  const kontext=await browser.newContext({viewport:{width:1280,height:880}})
  const p=await kontext.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>fehler.push(e.message))
  p.on('response',r=>{
    if (r.status()>=400 && !r.headers()['x-test-ablehnung']) fehler.push(r.status()+' '+r.url())
  })
  await p.goto(u.ort+'/anmelden')
  await p.fill('[name=mail]',mail)
  await p.fill('[name=passwort]',passwort)
  await p.click('form button.weiter[type=submit]')
  await p.fill('input[name=code]','123456')
  await p.click('form button.weiter[type=submit]')
  await p.waitForURL(u.ort+'/os/')
  await p.locator('.einstieg').waitFor()
  return p
}

try {
  const kim=await anmelden('Kim',true)
  const lea=await anmelden('Lea')
  const tom=await anmelden('Tom')
  const id=randomUUID()
  const inhalt={id,titel:'Ein Vorschlag',grund:'Ein Beispiel',person:'Lea',zeit:Date.now(),entwurf:'',projekt:'',
    verlauf:[],beitraege:[{person:'Lea',inhalt:'Nur dieses Beispiel <script>test</script>',zeit:Date.now(),zustimmung:[],anzahl:0}]}
  await u.pool.query("INSERT INTO mitte.eintrag(bereich,id,autor,inhalt,fassung) SELECT 'fragen',$1,id,$2,1 FROM mitte.konto WHERE name='Lea'",[id,inhalt])
  const ziel=u.ort+'/os/frage/'+id
  await tom.setViewportSize({width:375,height:720})
  await tom.goto(ziel)
  await lea.goto(ziel)
  await lea.locator('.beitragszeile').first().waitFor()
  assert.equal(await lea.locator('[data-melden]').count(),0)
  const flagge=tom.getByRole('button',{name:'Kommentar melden'})
  await flagge.focus()
  await tom.keyboard.press('Enter')
  const d=tom.locator('dialog.meldefenster')
  await d.locator('textarea').fill('Enthält unerlaubte Daten')
  await d.locator('input').check()
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth))
  await tom.route('**/api/meldungen',r=>r.abort(),{times:1})
  await d.getByText('Meldung senden').click()
  await d.getByText(/Verbindung fehlgeschlagen/).waitFor()
  assert.equal(await d.locator('textarea').inputValue(),'Enthält unerlaubte Daten')
  await d.getByText('Meldung senden').click()
  await tom.locator('.beitragszeile').getByText('In Prüfung').waitFor()
  await lea.reload()
  await lea.locator('.beitragszeile').getByText('In Prüfung').waitFor()
  await kim.reload()
  await kim.getByText('Eine Meldung prüfen').click()
  const fall=kim.locator('dialog.meldefenster')
  await fall.locator('blockquote').getByText(/Nur dieses Beispiel/).waitFor()
  assert.equal(await fall.locator('script').count(),0)
  await fall.locator('textarea').fill('Beispiel ist zulässig.')
  await fall.getByText('Freigeben').click()
  await fall.waitFor({state:'detached'})
  await tom.reload()
  await tom.locator('.beitragszeile').getByText(/Nur dieses Beispiel/).first().waitFor()
  await tom.setViewportSize({width:1280,height:840})
  await tom.click('#profilknopf')
  await tom.click('#profilmenue [data-meldeliste]')
  await tom.getByText('Beispiel ist zulässig.').waitFor()
  await tom.keyboard.press('Escape')
  await tom.goto(u.ort+'/os/konto/sicherheit')
  await tom.click('[data-meinungen]')
  await tom.getByRole('button',{name:'Ausdrücklich einwilligen'}).click()
  await tom.locator('dialog.meldefenster').waitFor({state:'detached'})
  await tom.reload()
  await tom.click('[data-meinungen]')
  await tom.getByRole('button',{name:'Einwilligung widerrufen'}).click()
  await tom.locator('dialog.meldefenster').waitFor({state:'detached'})
  const protokoll=(await u.pool.query("SELECT teilnahme FROM mitte.konto WHERE name='Tom'")).rows[0].teilnahme
  assert.deepEqual(protokoll.meinungen.map(m=>m.aktiv),[true,false])
  assert.deepEqual(fehler,[])
  console.log('Melden, Ausfall, Prüfung und Freigabe mit drei Konten und zwei Fenstergrößen bestanden.')
} finally {
  await browser.close()
  for (const f of ende) await f()
}
