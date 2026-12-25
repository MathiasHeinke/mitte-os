const assert = require('node:assert/strict')
const {mkdtemp, rm} = require('node:fs/promises')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {setTimeout: warten} = require('node:timers/promises')
const {_electron} = require('playwright-core')

async function pruefen() {
  const windows = process.platform === 'win32'
  const {pruefumgebung} = await import('../../../tests/pruefumgebung.mjs')
  const schluss = []
  const profil = await mkdtemp(join(tmpdir(), 'mitte-passkey-'))
  let programm
  try {
    const u = await pruefumgebung({after: fn => schluss.push(fn)}, 4362, false, false, 'localhost')
    const uid = crypto.randomUUID(), passwort = crypto.randomUUID()
    u.konten.set(uid, passwort)
    u.faktoren.add(uid)
    await u.pool.query('INSERT INTO mitte.konto(mail,name,uid) VALUES($1,$2,$3)', ['kim@example.org', 'Kim', uid])
    programm = await _electron.launch({
      executablePath: require('electron'), args: ['--user-data-dir=' + profil, '.'],
      cwd: join(__dirname, '..'), env: {...process.env, MITTE_TEST_ORT: u.ort}, timeout: 15000
    })
    let rahmen
    for (let i = 0; i < 100 && !rahmen; i++) {
      rahmen = programm.windows().find(w => w.url().endsWith('/fenster.html'))
      if (!rahmen) await warten(100)
    }
    assert.ok(rahmen, 'Einrichtung fehlt')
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
  } finally {
    await programm?.close()
    for (const ende of schluss.reverse()) await ende()
    await rm(profil, {recursive: true, force: true, maxRetries: 8, retryDelay: 150})
  }
}
pruefen().catch(fehler => { console.error(fehler); process.exitCode = 1 })
