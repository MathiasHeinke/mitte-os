import { pruefumgebung } from './pruefumgebung.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

// Vollständiger Durchlauf mit erfundenen Bewerbungen. Der Versand ist eine Attrappe.
const schluss=[]
const u=await pruefumgebung({after:fn=>schluss.push(fn)},4349)
const {pool,ort,post}=u
const pw=randomUUID(), fehler=[], seiten=[]
const bilder=process.env.MITTE_TEST_BILDER
let browser
async function anmelden(name) {
  const mail=name.toLowerCase()+'@example.org'
  const p=await (await browser.newContext({viewport:{width:1280,height:900}})).newPage()
  seiten.push(p)
  p.setDefaultTimeout(4500)
  await p.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>{throw new Error('Verstoß gegen '+e.violatedDirective)}))
  p.on('pageerror',e=>fehler.push(e.message))
  const weiter=()=>p.click('form button.weiter[type=submit]')
  await p.goto(ort+'/einladung')
  await p.fill('[name=mail]',mail)
  await weiter()
  await p.waitForSelector('#einmalcode')
  await p.fill('[name=code]',post.at(-1).text.match(/\d{6}/)[0])
  await weiter()
  await p.waitForURL(ort+'/einladung/abschliessen')
  await p.fill('[name=name]',name)
  await p.fill('[name=ort]','Berlin')
  await p.fill('[name=passwort]',pw)
  await p.check('[name=regeln]')
  await p.check('[name=meinungen]')
  await p.setInputFiles('[name=foto]','apps/web/medien/favicon.png')
  await p.waitForSelector('.fotokreis img:visible')
  await weiter()
  await p.waitForURL(ort+'/zweiter-faktor')
  await p.fill('[name=code]','123456')
  await weiter()
  await p.waitForURL(ort+'/os/')
  await p.waitForSelector('#profilknopf')
  return p
}
try {
  browser=await chromium.launch({channel:'chrome',headless:true})
  await pool.query("INSERT INTO mitte.konto(mail,verwaltung) VALUES('kim@example.org',true),('kai@example.org',false)")
  const a=await anmelden('Kim'), b=await anmelden('Kai')
  post.length=0
  const knopf=name=>a.getByRole('button',{name,exact:true})
  const stand=wert=>a.locator('.profilangaben dd').first().filter({hasText:new RegExp('^'+wert+'$')}).waitFor()
  const bild=async name=>{ if (bilder) await a.screenshot({path:bilder+'/'+name+'.png',fullPage:true}) }
  const eintragen=async (name,mail)=>{
    await a.goto(ort+'/os/mitglieder')
    await a.getByRole('link',{name:'Bewerbungen',exact:true}).click()
    await a.getByRole('link',{name:'Bewerbung eintragen'}).click()
    await a.fill('[name=name]',name)
    await a.fill('[name=mail]',mail)
    await a.fill('[name=eingang]','2026-01-15')
    await a.fill('[name=inhalt]','Ich möchte bei MITTE mitarbeiten.\n<b>Meine Themen</b> sind Bildung und Verwaltung.')
    await bild('formular')
    await knopf('Bewerbung eintragen').click()
    await stand('Eingegangen')
    assert.equal(await a.locator('.profilangaben b').count(),0)
    return a.url()
  }

  // Rückfrage und Zusage
  const nora=await eintragen('Nora Beispiel','nora@example.org')
  await knopf('Prüfung beginnen').click()
  await stand('In Prüfung')
  const schritt=a.locator('.bewerbungsschritt')
  assert.match(await schritt.innerText(),/keine E-Mail/)
  assert.match(await schritt.innerText(),/Antworten über den Link/)
  assert.equal(await schritt.locator('a[href^="mailto:"]').count(),0)
  await knopf('Rückfrage vermerken').click()
  await a.getByText('Bitte trage die Rückfrage ein.').waitFor()
  await a.fill('[name=notiz]','Woran möchtest du zuerst arbeiten?')
  assert.equal(await a.locator('#bewerbungsmeldung').textContent(),'')
  await a.setViewportSize({width:375,height:760})
  assert.equal(await schritt.evaluate(e=>e.scrollWidth<=e.clientWidth),true)
  await bild('naechster-schritt-mobil')
  await a.setViewportSize({width:1280,height:900})
  await bild('pruefung')
  await knopf('Rückfrage vermerken').click()
  await stand('Rückfrage offen')
  assert.equal(await a.inputValue('[name=notiz]'),'')
  await a.fill('[name=notiz]','An der Recherche zur Verwaltung.')
  await knopf('Antwort vermerken').click()
  await stand('In Prüfung')
  await knopf('Zusage vermerken').click()
  await stand('Zugesagt')
  assert.equal(post.length,0)
  assert.match(await schritt.innerText(),/nora@example.org[\s\S]*Antworten gehen an christian@mitte.de/)
  assert.equal(await schritt.locator('a').getAttribute('href'),'/api/einladung')
  await bild('zusage')
  await knopf('Einladung senden').click()
  await stand('Zugesagt · Eingeladen')
  assert.deepEqual(post.map(p=>p.mail),['nora@example.org'])
  assert.match(post[0].html,/einladung/)
  assert.doesNotMatch(post[0].html,/Woran möchtest du|Recherche zur Verwaltung/)
  assert.equal(await knopf('Entscheidung wieder öffnen').count(),0)
  assert.deepEqual(await a.locator('.bewerbungsverlauf li strong').allInnerTexts(),
    ['Bewerbung eingetragen','Prüfung begonnen','Rückfrage vermerkt','Antwort eingetragen','Zugesagt','Einladung verschickt'])
  await bild('eingeladen')
  await anmelden('Nora')
  await a.reload()
  await stand('Zugesagt · Beigetreten')
  assert.equal(await knopf('Einladung erneut senden').count(),0)
  post.length=0
  console.log('Rückfrage, Zusage und Einladung ok')

  // Absage, wieder öffnen, erneut absagen
  const ben=await eintragen('Ben Muster','ben@example.org')
  await knopf('Prüfung beginnen').click()
  await stand('In Prüfung')
  await a.fill('[name=notiz]','Derzeit nicht.')
  await knopf('Absage vermerken').click()
  await stand('Abgesagt')
  assert.equal(await knopf('Einladung senden').count(),0)
  await knopf('Entscheidung wieder öffnen').click()
  await stand('In Prüfung')
  await knopf('Absage vermerken').click()
  await stand('Abgesagt')
  await bild('absage')
  assert.equal(post.length,0)
  const gast=await (await browser.newContext()).newPage()
  assert.equal((await gast.request.post(ort+'/registrieren',{form:{mail:'ben@example.org'}})).status(),403)
  await gast.goto(ort+'/registrieren')
  assert.equal(await gast.locator('form').count(),0)
  assert.equal(post.length,0)
  console.log('Absage ok, Registrierung bleibt gesperrt')

  // Liste, Entwurf, doppelte Bewerbung und schmale Ansicht
  await a.goto(ort+'/os/mitglieder/bewerbungen')
  await a.getByText('Keine offenen Bewerbungen.').waitFor()
  assert.equal(await a.locator('.liste a.reihe').count(),2)
  const eva=await eintragen('Eva Probe','eva@example.org')
  await a.goto(ort+'/os/mitglieder/bewerbungen/neu')
  await a.fill('[name=name]','Eva Probe')
  await a.fill('[name=mail]','eva@example.org')
  await a.fill('[name=inhalt]','Noch einmal.')
  await knopf('Bewerbung eintragen').click()
  await a.getByText('Zu dieser Adresse gibt es schon eine offene Bewerbung.').waitFor()
  assert.equal(await a.inputValue('[name=inhalt]'),'Noch einmal.')
  for (const weg of [ort+'/os/mitglieder/bewerbungen',ort+'/os/mitglieder/bewerbungen/neu',nora,ben,eva]) {
    await a.goto(weg)
    await a.locator('h1').waitFor()
    for (const width of [320,390,768,1280]) {
      await a.setViewportSize({width,height:844})
      assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),weg+' bei '+width+' Pixeln')
    }
  }
  await a.setViewportSize({width:390,height:844})
  await a.goto(nora)
  await a.locator('.bewerbungsverlauf').waitFor()
  await bild('schmal')
  await a.goto(ort+'/os/mitglieder/bewerbungen')
  await a.locator('.liste a.reihe').first().waitFor()
  await bild('liste')
  await a.setViewportSize({width:1280,height:900})

  // Die persönliche Bestätigung gilt nur für die konkret angezeigte Nachricht.
  await a.goto(eva)
  await knopf('Prüfung beginnen').click()
  await stand('In Prüfung')
  const id=Number(eva.split('/').pop())
  const vorbereiten=async()=>{
    const r=await a.request.put(ort+'/api/bewerbungen/mcp?app=Beispiel',{headers:{Origin:ort,'X-Mitte-Profil':'1'},
      data:{id,stand:2,art:'zusage',nachricht:'Wir freuen uns auf deine Ideen.'}})
    assert.equal(r.status(),200)
    await knopf('Aktualisieren').click()
    await a.locator('.ki-entwurf').waitFor()
    assert.match(await a.locator('.ki-entwurf').innerText(),/eva@example.org/)
  }
  await vorbereiten()
  await knopf('Entwurf verwerfen').click()
  await a.locator('.ki-entwurf').waitFor({state:'detached'})
  assert.equal(post.length,0)
  await a.setViewportSize({width:320,height:760})
  await vorbereiten()
  assert.ok(await a.locator('.ki-entwurf').evaluate(el=>el.scrollWidth<=el.clientWidth))
  await knopf('Zusage bestätigen und senden').click()
  await stand('Zugesagt')
  assert.equal(post.length,1)
  assert.match(post[0].text,/Wir freuen uns auf deine Ideen/)
  await a.getByText('Entwurf von Lokal · Beispiel bestätigt.').waitFor()
  await a.setViewportSize({width:1280,height:900})

  // Ohne Verwaltung sind weder Verweis noch Inhalt sichtbar.
  await b.goto(ort+'/os/mitglieder')
  await b.locator('h1').waitFor()
  assert.equal(await b.getByRole('link',{name:'Bewerbungen',exact:true}).count(),0)
  await b.goto(nora)
  await b.getByText('Nur die Verwaltung kann Bewerbungen sehen.').waitFor()
  assert.doesNotMatch(await b.locator('body').innerText(),/nora@example/)

  await a.goto(eva)
  await a.getByText('Bewerbung löschen',{exact:true}).click()
  await knopf('Endgültig löschen').click()
  await a.waitForURL(ort+'/os/mitglieder/bewerbungen')
  await a.getByText('Keine offenen Bewerbungen.').waitFor()
  assert.equal((await pool.query("SELECT 1 FROM mitte.bewerbung WHERE mail='eva@example.org'")).rowCount,0)
  assert.deepEqual(fehler,[])
  console.log('Liste, Rechte, schmale Ansicht und Löschen ok')
} catch(e) {
  for (const p of seiten) console.log(p.url(),(await p.locator('body').innerText()).slice(-500))
  throw e
} finally {
  await browser?.close()
  for (const fn of schluss.reverse()) await fn()
}
