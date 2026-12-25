const {test} = require('node:test')
const assert = require('node:assert/strict')
const {EventEmitter} = require('node:events')
const {execFileSync} = require('node:child_process')
const {mkdtempSync, mkdirSync, existsSync, writeFileSync, rmSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {merkmal, installation, neuInstalliert, profilordner} = require('../profil-mac.cjs')
const {zuruecksetzen} = require('../profil.cjs')
const {anmelden, antwort, gueltig} = require('../passkey-mac.cjs')

function testordner(t) {
  const pfad = mkdtempSync(join(tmpdir(), 'mitte-mac-'))
  t.after(() => rmSync(pfad, {recursive: true, force: true}))
  return pfad
}

test('Installation, normaler Start, automatisches Update und erneute Kopie derselben Version', {
  skip: process.platform !== 'darwin'
}, t => {
  const ordner = testordner(t)
  const programm = join(ordner, 'MacOS', 'Mitte')
  writeFileSync(join(ordner, 'Info.plist'), '')
  const neu = installation(programm, '0.2.3')
  const alt = {kennung: 'vorher', version: '0.2.2'}
  assert.ok(neuInstalliert(neu))
  assert.ok(neuInstalliert(neu, alt))
  assert.equal(neuInstalliert(installation(programm, neu.version), neu), false)
  execFileSync('/usr/bin/xattr', ['-w', merkmal, neu.version, neu.datei])
  assert.equal(neuInstalliert(neu, alt), false)
  assert.equal(neuInstalliert(neu), false, 'Update einer alten Fassung ohne Installationskennung')
  assert.ok(neuInstalliert(neu, {...alt, version: neu.version}))
})

test('Zurücksetzen bleibt auf das Testprofil oder die beiden eigenen Standardprofile beschränkt', async t => {
  const basis = testordner(t)
  const [profil, alt, probe] = ['Mitte', 'MITTE OS', 'Probe'].map(name => join(basis, name))
  for (const ordner of [profil, alt, probe]) {
    mkdirSync(join(ordner, 'Partitions', 'mitte-os'), {recursive: true})
    writeFileSync(join(ordner, 'einstellungen.json'), '{}')
    writeFileSync(join(ordner, 'symbol-auswaehlen'), '')
    writeFileSync(join(ordner, 'behalten'), '')
  }
  const leer = async () => {}
  const sitzung = {closeAllConnections: leer, clearData: leer, clearAuthCache: leer, clearCache: leer, cookies: {flushStore: leer}}
  await zuruecksetzen({sitzung, profil: probe, ordnerliste: profilordner(basis, probe), standardSymbol: leer})
  assert.ok(existsSync(join(profil, 'einstellungen.json')))
  assert.ok(existsSync(join(alt, 'symbol-auswaehlen')))
  assert.ok(!existsSync(join(probe, 'einstellungen.json')))
  await zuruecksetzen({sitzung, profil, ordnerliste: profilordner(basis, profil), standardSymbol: leer})
  for (const ordner of [profil, alt]) {
    assert.ok(!existsSync(join(ordner, 'einstellungen.json')))
    assert.ok(!existsSync(join(ordner, 'symbol-auswaehlen')))
    assert.ok(existsSync(join(ordner, 'behalten')))
  }
  assert.ok(!existsSync(join(alt, 'Partitions', 'mitte-os')))
  assert.ok(existsSync(join(profil, 'Partitions', 'mitte-os')))
})

const ort = 'https://mitte.de'
const challenge = Buffer.alloc(32, 7).toString('base64url')
const optionen = {challenge, rpId: 'mitte.de', userVerification: 'required'}
const daten = (flags, extras = {}) => ({
  clientDataJSON: Buffer.from(JSON.stringify({type: 'webauthn.get', origin: ort, challenge, ...extras})),
  authenticatorData: Buffer.from([...Buffer.alloc(32), flags, 0, 0, 0, 0]),
  id: Buffer.from([251]), signature: Buffer.from([255]), userHandle: Buffer.from([1])
})

test('macOS verlangt die Bestätigung bei Passwortmanagern und Sicherheitsschlüsseln', {
  skip: process.platform !== 'darwin'
}, t => {
  const programm = join(testordner(t), 'Anfragen')
  execFileSync('xcrun', ['clang', '-O2', '-Wall', '-Werror', '-fobjc-arc', '-Wl,-dead_strip',
    '-Wl,-undefined,dynamic_lookup', '-framework', 'AppKit', '-framework', 'AuthenticationServices',
    '-I', require('node-api-headers').include_dir, join(__dirname, 'PasskeyAnfragen.m'), '-o', programm])
  execFileSync(programm)
})

test('Anmeldung verlangt die richtige Domain, die aktuelle Anfrage und die Benutzerbestätigung', () => {
  assert.ok(gueltig(optionen))
  for (const abweichung of [{challenge: 'kurz'}, {rpId: 'example.org'}, {userVerification: 'preferred'},
    {allowCredentials: [{id: 'abc'}]}]) assert.ok(!gueltig({...optionen, ...abweichung}))
  for (const flags of [0, 1, 4]) assert.ok(antwort(daten(flags), challenge).fehler)
  for (const feld of [{origin: 'https://example.org'}, {type: 'webauthn.create'}, {crossOrigin: true}, {challenge: 'alt'}]) {
    assert.ok(antwort(daten(5, feld), challenge).fehler)
  }
  const {passkey} = antwort(daten(5), challenge)
  assert.equal(passkey.id, '-w')
  assert.equal(passkey.rawId, passkey.id)
  assert.equal(passkey.response.signature, '_w')
  assert.equal(passkey.response.userHandle, 'AQ')
})

test('Nur eine sichtbare Anmeldung darf den Dialog öffnen. Wechsel und Abbruch erlauben einen neuen Versuch.', async () => {
  const ipcMain = new EventEmitter(), web = new EventEmitter(), fenster = new EventEmitter()
  let handler, liefern, abbrueche = 0, sichtbar = false
  ipcMain.handle = (_, fn) => { handler = fn }
  fenster.isFocused = () => true
  web.isDestroyed = () => false
  web.mainFrame = {url: ort + '/anmelden'}
  const e = {sender: web, senderFrame: web.mainFrame}
  anmelden({ipcMain, web, fenster, ort, sichtbar: () => sichtbar, laden: () => ({
    start(bytes, fertig) { assert.equal(bytes.toString('base64url'), challenge); liefern = fertig },
    abbrechen() { abbrueche++ }
  })})
  assert.ok((await handler(e, optionen)).fehler)
  sichtbar = true
  assert.ok((await handler({...e, senderFrame: {...web.mainFrame}}, optionen)).fehler)
  web.mainFrame.url = ort + '/os/'
  assert.ok((await handler(e, optionen)).fehler)
  assert.equal(liefern, undefined)
  web.mainFrame.url = ort + '/zweiter-faktor'
  const erster = handler(e, optionen)
  assert.ok((await handler(e, optionen)).fehler)
  web.emit('did-start-navigation', {isMainFrame: true, isSameDocument: false})
  liefern(daten(5))
  assert.equal((await erster).fehler, 'abbruch')
  const zweiter = handler(e, optionen)
  ipcMain.emit('passkey-abbrechen', e)
  assert.equal((await zweiter).fehler, 'abbruch')
  assert.equal(abbrueche, 2)
  const dritter = handler(e, optionen)
  liefern(daten(5))
  assert.ok((await dritter).passkey)
})
