import { pruefumgebung } from './pruefumgebung.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const schluss=[]
const u=await pruefumgebung({after:fn=>schluss.push(fn)},4347)
let browser
const fehler=[]
const seiten=[]
async function kopfPruefen(a) {
  const vorher=a.viewportSize()
  for (const breite of [320,375,390,480,481,760,761,768,931,961,1024,1221,1440]) {
    await a.setViewportSize({width:breite,height:844})
    await a.evaluate(()=>document.fonts.ready)
    const passt=await a.locator('header').evaluate(el=>{
      const marke=el.querySelector('.marke').getBoundingClientRect()
      const aktionen=el.querySelector('.aktionen').getBoundingClientRect()
      const nav=el.querySelector('nav').getBoundingClientRect()
      return marke.right<=aktionen.left && aktionen.right<=innerWidth &&
        (!nav.width || (marke.right<=nav.left && nav.right<=aktionen.left))
    })
    assert.ok(passt,'Kopfzeile bei '+breite+' Pixeln')
  }
  await a.setViewportSize(vorher)
}
try {
  browser=await chromium.launch({channel:'chrome',headless:true})
  const pw=randomUUID()
  const {pool,ort,post}=u
  for (const [name,nr] of [['Kim',1],['Kai',2]]) {
    const mail=name.toLowerCase()+'@example.org'
    await pool.query('INSERT INTO mitte.konto(mail,verwaltung) VALUES($1,$2)',[mail,nr===1])
    const p=await browser.newPage()
    seiten.push(p)
    p.setDefaultTimeout(4500)
    p.on('pageerror',e=>{fehler.push(e.message);console.log(e.stack?.slice(0,400))})
    let erwartet
    p.on('response',r=>{
      if (r.status()===401 && r.url()===erwartet) erwartet=null
      else if (r.status()>=400) {console.log(r.status(),r.url());fehler.push(r.url())}
    })
    const klick=()=>p.click('form button.weiter[type=submit]')
    const wiederholen=async()=>{
      const feld=p.locator('input[autocomplete=one-time-code][data-1p-ignore]')
      assert.equal(await p.locator('[type=password]').count(),0)
      await feld.fill('000000')
      erwartet=p.url()
      await klick()
      await p.getByRole('alert').waitFor()
      assert.equal(erwartet,null)
      assert.equal(await feld.inputValue(),'')
      await p.waitForSelector('#einmalcode:focus')
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    }
    await p.goto(ort+'/')
    await p.getByRole('heading',{name:/Demokratie neu denken/}).waitFor()
    if (nr===1) await kopfPruefen(p)
    await p.getByRole('link',{name:'Registrieren',exact:true}).click()
    await p.fill('[name=mail]',mail)
    await klick()
    await p.waitForSelector('#einmalcode')
    const anzahl=post.length
    if (nr===1) await p.setViewportSize({width:390,height:844})
    await wiederholen()
    assert.equal(post.length,anzahl)
    await p.fill('[name=code]',post.at(-1).text.match(/\d{6}/)[0])
    await klick()
    await p.waitForURL(ort+'/registrieren/abschliessen')
    assert.equal(await p.locator('[name=code]').count(),0)
    const formular=p.locator('form:has(input[autocomplete=new-password])')
    assert.equal(await formular.locator('input[autocomplete=username]').inputValue(),mail)
    await p.fill('[name=name]',name)
    await p.fill('[name=passwort]',pw)
    await klick()
    await p.waitForURL(ort+'/zweiter-faktor')
    await wiederholen()
    await p.fill('[name=code]','123456')
    await klick()
    await p.waitForURL(ort+'/os/')
    await p.setViewportSize({width:1280,height:800})
    await p.waitForSelector('#profilknopf')
    if (nr===1) {
      await p.goto(ort+'/')
      await p.locator('header form[action="/abmelden"] button').click()
      await p.locator('header a[href="/anmelden"]').click()
      await p.fill('[autocomplete=username]',mail)
      await p.fill('[autocomplete=current-password]',pw)
      await klick()
      await p.waitForURL(ort+'/zweiter-faktor')
      await wiederholen()
      await p.fill('[name=code]','123456')
      await klick()
      await p.waitForSelector('#profilknopf')
    }
    console.log('Anmeldung',name,await p.locator('main').innerText().then(s=>s.slice(0,90)))
  }
  const [a,b]=seiten
  await a.getByRole('link',{name:'Mitte, Startseite'}).click()
  await a.locator('header a[href="/os/"]').waitFor()
  await kopfPruefen(a)
  await a.setViewportSize({width:375,height:812})
  await a.getByRole('button',{name:'Menü öffnen'}).click()
  await a.locator('header nav').getByText('Bibliothek').click()
  await a.waitForURL(ort+'/bibliothek/')
  await a.getByRole('link',{name:'Dashboard',exact:true}).click()
  await a.waitForSelector('#seite:not([aria-busy])')
  await a.setViewportSize({width:1280,height:800})
  console.log('Startseite, Menü und Dashboard ok')
  const weg=async (p,s)=>{await p.goto(ort+'/os/'+s);await p.waitForSelector('#profilknopf')}
  const eintragen=async (p,route,id,werte)=>{
    await weg(p,route)
    for (const [feld,wert] of Object.entries(werte)) await p.fill('#'+id+' [name='+feld+']',wert)
    const r=p.waitForResponse(r=>r.request().method()==='PUT')
    await p.click('#'+id+' [type=submit]')
    const ant=await r
    console.log('Gespeichert',route,ant.status())
    assert.equal(ant.status(),200)
  }
  await eintragen(a,'teams/neu','team-editor',{titel:'Testteam'})
  await eintragen(a,'projekt/neu','projekt-editor',{titel:'Testprojekt',ziel:'Erste Schritte'})
  await eintragen(a,'aufgabe/neu','aufgaben-editor',{titel:'Testaufgabe',inhalt:'@Kai **Bitte testen**'})
  await eintragen(a,'frage/neu','fragen-editor',{titel:'Wie geht es weiter?',grund:'Beispiel'})
  await eintragen(a,'wissen/neu','artikel-editor',{titel:'Anleitung',inhalt:'Testartikel'})
  await weg(b,'konto/benachrichtigungen')
  console.log('Hinweise',await b.locator('main').innerText())
  await b.getByText('Du wurdest erwähnt').first().click()
  await b.waitForSelector('#kommentar textarea')
  await b.fill('#kommentar textarea','Testkommentar')
  await b.click('#kommentar [type=submit]')
  await b.getByText('Testkommentar',{exact:true}).first().waitFor()
  await b.waitForFunction(()=>!schreibt && !offen)
  await weg(a,'aufgaben')
  await a.getByText('Testaufgabe').first().click()
  await a.getByText('Testkommentar',{exact:true}).first().waitFor()
  console.log('Zweiter Browser, Kommentar ok')
  await weg(a,'nachrichten/mitglied-Kai')
  await a.fill('#direktnachricht textarea','Private Testnachricht')
  const eingang=a.waitForResponse(r=>r.request().method()==='PUT')
  await a.click('#direktnachricht [type=submit]')
  assert.equal((await eingang).status(),200)
  await weg(b,'nachrichten/mitglied-Kim')
  await b.getByText('Private Testnachricht',{exact:true}).first().waitFor()
  await b.waitForFunction(()=>!schreibt && !offen)
  await weg(a,'konto/ort')
  await a.fill('[name=ort]','Leipzig')
  await a.click('#konto-formular button[type=submit]')
  await a.waitForFunction(()=>!schreibt && !offen)
  await weg(b,'mitglieder')
  await b.getByText(/Leipzig/).first().waitFor()
  await weg(a,'fragen')
  await a.getByText('Wie geht es weiter?',{exact:true}).first().click()
  await a.getByText('Entscheidung festhalten',{exact:true}).first().click()
  await a.fill('[name=ergebnis]','Mit dem Test beginnen')
  await a.fill('[name=grund]','Fehler vor dem Start erkennen')
  const entscheidung=a.waitForResponse(r=>r.request().method()==='PUT')
  await a.click('#entscheidung-editor button[type=submit]')
  assert.equal((await entscheidung).status(),200)
  await weg(b,'entscheidungen')
  await b.getByText('Mit dem Test beginnen',{exact:true}).first().waitFor()
  console.log('Direktnachricht, Profil und Entscheidung ok')
  await a.setViewportSize({width:390,height:844})
  for(const s of ['aufgaben','fragen','mitglieder','projekte','wissen','teams','nachrichten','entscheidungen','konto/benachrichtigungen']) {
    await a.goto(ort+'/os/'+s)
    await a.waitForSelector('#seite:not([aria-busy])')
    const groesse=await a.locator('main').evaluate(e=>e.scrollWidth-e.clientWidth)
    console.log('Mobil',s,groesse)
    assert.ok(groesse<4)
  }
  await b.click('#profilknopf')
  await b.getByText('Abmelden',{exact:true}).first().click()
  await b.waitForURL(ort+'/')
  await b.locator('header a[href="/anmelden"]').waitFor()
  await a.goto(ort+'/')
  await a.locator('header form[action="/abmelden"] button').click()
  await a.locator('header a[href="/registrieren"]').waitFor()
  assert.equal((await a.request.get(ort+'/api/stand')).status(),401)
  assert.equal((await b.request.get(ort+'/api/stand')).status(),401)
  console.log('Abmeldung ok')
  const args=['-h',process.env.MITTE_TEST_SOCKET,'-p',process.env.MITTE_TEST_PORT]
  const sicherung=execFileSync('pg_dump',[...args,'-Fc','-n','mitte',u.name])
  const neu=u.name+'_wiederhergestellt'
  execFileSync('createdb',[...args,neu])
  try {
    execFileSync('pg_restore',[...args,'--exit-on-error','-d',neu],{input:sicherung})
    const lesen=name=>execFileSync('psql',[...args,'-At',name,'-c','SELECT inhalt FROM mitte.eintrag ORDER BY erstellt']).toString()
    assert.equal(lesen(u.name),lesen(neu))
    console.log('PostgreSQL-Wiederherstellung ok')
  } finally { execFileSync('dropdb',[...args,neu]) }
  assert.deepEqual(fehler,[])
} catch(e) {
  for (const p of seiten) console.log(p.url(),(await p.locator('body').innerText()).slice(-400))
  throw e
} finally {
  await browser?.close()
  for (const fn of schluss.reverse()) await fn()
}
