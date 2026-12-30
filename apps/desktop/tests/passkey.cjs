const assert = require('node:assert/strict')
const {mkdtemp, rm} = require('node:fs/promises')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {pfad, symbolwahl} = require('./testversion.cjs')
const {setTimeout: warten} = require('node:timers/promises')
const {_electron} = require('playwright-core')

// Das Anmeldeformular stammt vom lokalen Dienst. Diese eigene, flüchtige
// Sitzung beantwortet alle HTTPS-Aufrufe selbst und verwendet keinen Passkey.
async function macAnmeldung(programm, ort) {
  const html = await (await fetch(ort + '/anmelden?weiter=%2Fos%2Faufgaben')).text()
  const skript = await (await fetch(ort + '/os/passkey.js')).text()
  const offen = programm.waitForEvent('window', {timeout: 8000})
  await programm.evaluate(({BrowserWindow, session, ipcMain}, {html, skript, preload}) => {
    const partition = 'anmeldetest'
    const test = session.fromPartition(partition)
    globalThis.anfragen = 0
    test.protocol.handle('https', async r => {
      const pfad = new URL(r.url).pathname
      if (pfad === '/anmelden') return new Response(html, {headers: {'Content-Type': 'text/html'}})
      if (pfad === '/os/passkey.js') return new Response(skript, {headers: {'Content-Type': 'text/javascript'}})
      if (pfad === '/api/passkeys/anmelden' && r.method === 'PUT') {
        globalThis.anfragen++
        return Response.json({rpId: 'mitte.de', userVerification: 'required'})
      }
      if (pfad === '/zweiter-faktor' && r.method === 'POST') {
        const felder = new URLSearchParams(await r.text())
        globalThis.ergebnis = [felder.get('weiter'), JSON.parse(felder.get('passkey')).id]
        return new Response('Fertig')
      }
      return new Response('', {status: 404})
    })
    ipcMain.handle('passkey', () => globalThis.anfragen === 1 ? {fehler: 'abbruch'} : {passkey: {id: 'probe'}})
    globalThis.probe = new BrowserWindow({webPreferences: {
      partition, preload, sandbox: true, contextIsolation: true, additionalArguments: ['--mitte-passkey']
    }})
    void globalThis.probe.loadURL('https://mitte.de/anmelden')
  }, {html, skript, preload: join(__dirname, '../arbeitsbereich.cjs')})
  const seite = await offen
  seite.setDefaultTimeout(5000)
  const knopf = seite.locator('#passkey-anmelden')
  await knopf.waitFor()
  await knopf.evaluate(e => e.click())
  assert.equal(await programm.evaluate(() => globalThis.anfragen), 0)
  await knopf.click()
  await seite.getByText('Es wurde kein Passkey verwendet.', {exact: false}).waitFor()
  assert.ok(await knopf.isEnabled())
  await knopf.press('Enter')
  await seite.waitForURL('https://mitte.de/zweiter-faktor')
  assert.equal(await programm.evaluate(() => globalThis.anfragen), 2)
  assert.deepEqual(await programm.evaluate(() => globalThis.ergebnis), ['/os/aufgaben', 'probe'])
  await seite.close()
  console.log('Mac-Anmeldeformular, Abbruch, erneuter Versuch und Rücksprung geprüft.')
}

async function pruefen() {
  const windows = process.platform === 'win32'
  const {pruefumgebung} = await import('../../../tests/pruefumgebung.mjs')
  const {beiAnmeldung, fassung} = await import('../../staging/teilnahme.mjs')
  const schluss = []
  const profil = await mkdtemp(join(tmpdir(), 'mitte-passkey-'))
  let programm
  try {
    const u = await pruefumgebung({after: fn => schluss.push(fn)}, Number(process.env.MITTE_TEST_PASSKEY_PORT || 4362), false, false, 'localhost')
    const uid = crypto.randomUUID(), passwort = crypto.randomUUID()
    u.konten.set(uid, passwort)
    u.faktoren.add(uid)
    await u.pool.query('INSERT INTO mitte.konto(mail,name,uid,teilnahme) VALUES($1,$2,$3,$4)',
      ['kim@example.org', 'Kim', uid, beiAnmeldung({meinungen: fassung})])
    const starten = () => _electron.launch({
      executablePath: require(join(pfad, 'node_modules/electron')), args: ['--user-data-dir=' + profil, '.'],
      cwd: pfad, env: {...process.env, MITTE_TEST_ORT: u.ort}, timeout: 15000
    })
    async function einrichten() {
      programm = await starten()
      for (let i = 0; i < 100; i++) {
        const rahmen = programm.windows().find(w => w.url().endsWith('/fenster.html'))
        if (rahmen) return rahmen
        await warten(100)
      }
      assert.fail('Einrichtung fehlt')
    }
    const rahmen = await einrichten()
    await rahmen.locator('.motive label').nth(1).click({timeout: 10000})
    await rahmen.locator('form [type=submit]').click({timeout: 10000})
    const seite = programm.windows().find(w => w !== rahmen)
    seite.setDefaultTimeout(8000)
    await seite.waitForURL(u.ort + '/anmelden**')
    // Vor der Simulation prüfen, ob Electron den macOS-Anbieter wirklich aktiviert.
    if (windows) assert.equal(await seite.evaluate(() => PublicKeyCredential.isConditionalMediationAvailable()), false)
    else assert.equal(await seite.evaluate(() => PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()), true)
    const cdp = await seite.context().newCDPSession(seite)
    await cdp.send('WebAuthn.enable')
    await cdp.send('WebAuthn.addVirtualAuthenticator', {options: {protocol: 'ctap2', transport: 'internal',
      hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true}})
    // Auch wenn Electron Vorschläge anbietet, darf erst der Klick die Systemauswahl starten.
    if (!windows) await seite.addInitScript(() => {
      PublicKeyCredential.isConditionalMediationAvailable = async () => true
    })
    let anfragen = 0
    seite.on('request', anfrage => {
      if (anfrage.url() === u.ort + '/api/passkeys/anmelden') anfragen++
    })
    await seite.reload()
    const knopf = seite.locator('#passkey-anmelden')
    await seite.focus('[name=mail]')
    assert.equal(anfragen, 0, 'Kein automatischer Passkey-Vorschlag in der Desktop-App')
    await knopf.click()
    await seite.getByText('Es wurde kein Passkey verwendet.', {exact: false}).waitFor()
    assert.equal(anfragen, 1)
    assert.ok(await knopf.isEnabled())
    await seite.fill('[name=mail]', 'kim@example.org')
    await seite.fill('[name=passwort]', passwort)
    await seite.click('form button.weiter')
    await seite.fill('[name=code]', '123456')
    await seite.click('form button.weiter')
    await seite.waitForURL(u.ort + '/os/')
    await seite.goto(u.ort + '/os/konto/sicherheit')
    await seite.click('#passkey-neu')
    await seite.fill('#bestaetigung-passwort', passwort)
    await seite.fill('#bestaetigung-code', '123456')
    await seite.click('#bestaetigen')
    await seite.getByText('Passkey jetzt einrichten', {exact: true}).click()
    await seite.locator('#passkeyinfo', {hasText: 'Passkey eingerichtet'}).waitFor()
    if (!await seite.locator('#profilknopf').isVisible()) await seite.click('header [data-aktion=menue]')
    await seite.click('#profilknopf')
    await seite.click('[data-aktion=konto-abmelden]')
    if (symbolwahl) await rahmen.locator('form [type=submit]').click({timeout: 5000})
    await knopf.waitFor()
    await seite.goto(u.ort + '/anmelden?weiter=%2Fos%2Faufgaben')
    await programm.evaluate(({dialog}) => {
      globalThis.auswahl = []
      dialog.showMessageBox = async (_fenster, {buttons, cancelId}) => {
        globalThis.auswahl.push(buttons)
        return {response: globalThis.auswahl.length === 1 ? cancelId : 0}
      }
    })
    // Windows übernimmt den einzelnen bestätigten Treffer ohne weitere Auswahl.
    if (!windows) {
      await knopf.click()
      await seite.getByText('Es wurde kein Passkey verwendet.', {exact: false}).waitFor()
      assert.ok(await knopf.isEnabled())
    }
    assert.equal((await u.pool.query('SELECT 1 FROM mitte.passkey WHERE benutzt IS NOT NULL')).rowCount, 0)
    await knopf.press('Enter')
    await seite.waitForURL(u.ort + '/os/aufgaben')
    assert.deepEqual(await programm.evaluate(() => globalThis.auswahl), windows ? [] : Array(2).fill(['kim@example.org', 'Abbrechen']))
    await seite.getByRole('heading', {name: 'Aufgaben', exact: true, level: 1}).waitFor()
    assert.equal((await u.pool.query('SELECT 1 FROM mitte.passkey WHERE benutzt IS NOT NULL')).rowCount, 1)
    console.log('Passwort, Einrichtung und Anmeldung mit virtuellem Passkey in der Desktop-App geprüft.')
    if (symbolwahl) {
      await seite.evaluate(() => localStorage.setItem('test', 'vorhanden'))
      await programm.evaluate(({app, dialog}) => {
        app.relaunch = () => { globalThis.neustart = true }
        app.once('will-quit', () => { if (!globalThis.neustart) app.exit(1) })
        dialog.showErrorBox = () => app.exit(1)
      })
      const zuruecksetzen = bestaetigt => programm.evaluate(async ({Menu, dialog}, ja) => {
        dialog.showMessageBox = async (_fenster, {buttons, defaultId, cancelId}) => {
          if (defaultId !== 0 || cancelId !== 0 || buttons[0] !== 'Abbrechen') throw new Error('Bestätigung fehlt')
          return {response: ja ? 1 : cancelId}
        }
        const eintrag = Menu.getApplicationMenu().items[0].submenu.items.find(e => e.label.startsWith('Mitte vollständig'))
        await eintrag.click()
      }, bestaetigt)
      await zuruecksetzen(false)
      assert.equal(await seite.evaluate(() => localStorage.getItem('test')), 'vorhanden')
      assert.equal(seite.url(), u.ort + '/os/aufgaben')
      await seite.evaluate(() => { window.onbeforeunload = e => { e.preventDefault(); e.returnValue = true } })
      try {
        await zuruecksetzen(true)
        let meldung
        for (let i = 0; i < 50 && !meldung; i++) {
          meldung = programm.windows().find(w => w.url().endsWith('/fenster.html#meldung'))
          if (!meldung) await warten(100)
        }
        assert.ok(meldung, 'Hinweis zu offenen Änderungen fehlt')
        await meldung.getByText(/Änderungen gespeichert/).waitFor({timeout: 5000})
        assert.equal(await seite.evaluate(() => localStorage.getItem('test')), 'vorhanden')
      } finally { await seite.evaluate(() => { window.onbeforeunload = null }) }
      const prozess = programm.process()
      const ende = programm.waitForEvent('close', {timeout: 12000})
      await zuruecksetzen(true)
      await ende
      if (prozess.exitCode === null) await require('node:events').once(prozess, 'exit')
      assert.equal(prozess.exitCode, 0)
      programm = undefined
      const neu = await einrichten()
      assert.equal(await neu.locator(':checked').inputValue({timeout: 5000}), '6')
      await neu.locator('form [type=submit]').click()
      const anmeldung = programm.windows().find(w => w !== neu)
      await anmeldung.waitForURL(u.ort + '/anmelden**', {timeout: 8000})
      assert.equal(await anmeldung.evaluate(() => localStorage.getItem('test')), null)
      assert.equal((await u.pool.query('SELECT 1 FROM mitte.passkey')).rowCount, 1)
      console.log('Zurücksetzen abgebrochen, bestätigt und nach dem Neustart geprüft.')
      if (!windows) await macAnmeldung(programm, u.ort)
    }
  } finally {
    await programm?.close()
    for (const ende of schluss.reverse()) await ende()
    await rm(profil, {recursive: true, force: true, maxRetries: 8, retryDelay: 150})
  }
}
pruefen().catch(fehler => { console.error(fehler); process.exitCode = 1 })
