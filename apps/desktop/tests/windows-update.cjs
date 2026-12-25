const test = require('node:test')
const assert = require('node:assert/strict')
const {createServer, request} = require('node:http')
const {once} = require('node:events')
const {mkdtemp, writeFile, readFile, rm} = require('node:fs/promises')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {createRequire} = require('node:module')
const ausWindows = createRequire(require.resolve('../../windows/package.json'))
const {NsisUpdater} = ausWindows('electron-updater')
const {ElectronHttpExecutor} = ausWindows('electron-updater/out/electronHttpExecutor')
const {basis, signatur, kanalPruefen, updateDatei} = require('../windows-freigabe.cjs')
const {einstellungen} = require('../windows-paket.cjs')
const {version, mitteVersion} = require('../package.json')

test('Nur signierte Builds bekommen Updates und einen festgelegten Herausgeber', () => {
  const name = 'Testverlag'
  const cloud = {MITTE_SIGNATUR_ENDPUNKT: 'https://weu.codesigning.azure.net',
    MITTE_SIGNATUR_KONTO: 'beispiel', MITTE_SIGNATUR_PROFIL: 'test'}
  assert.throws(() => signatur({}), /Herausgeber/)
  assert.throws(() => einstellungen('x64', name, {MITTE_SIGNATUR_KONTO: 'test'}), /Endpunkt/)
  for (const chip of ['x64', 'arm64']) {
    const lokal = einstellungen(chip, undefined, cloud)
    assert.equal(lokal.publish, 'never')
    assert.equal(lokal.config.extraMetadata.windowsUpdates, false)
    assert.equal(lokal.config.publish, null)
    assert.equal(lokal.config.win.signExecutable, false)
    const auftrag = einstellungen(chip, name, cloud)
    const {config} = auftrag
    assert.equal(auftrag.publish, 'never')
    assert.equal(config.forceCodeSigning, true)
    assert.equal(config.extraMetadata.windowsUpdates, true)
    assert.equal(config.win.azureSignOptions.publisherName, name)
    assert.equal(einstellungen(chip, name, {}).config.win.signtoolOptions.certificateSubjectName, name)
    const korrekt = {...config.publish, publisherName: [name]}
    kanalPruefen(JSON.stringify(korrekt), chip, name)
    for (const falsch of [{channel: 'latest'}, {url: 'https://example.org/'},
      {publisherName: null}, {publisherName: ['Fremd', name]}]) {
      assert.throws(() => kanalPruefen(JSON.stringify({...korrekt, ...falsch}), chip, name))
    }
  }
})

// Der echte NSIS-Updater bekommt nur lokale Testdaten. Keine EXE wird ausgeführt.
for (const chip of ['x64', 'arm64']) test('Update für ' + chip + ' nach Abbruch erneut laden und prüfen', async t => {
  const ordner = await mkdtemp(join(tmpdir(), 'mitte-update-'))
  const paket = Buffer.from('Fiktives Paket für ' + chip)
  const info = updateDatei(chip, paket)
  const ziel = 'Mitte-' + mitteVersion + '-' + chip + '.exe'
  assert.equal(info.files[0].url, basis.replace('windows-aktuell/', 'windows-v' + mitteVersion + '/') + ziel)
  let versuch = 0, pruefungen = 0, bereit = 0
  const server = createServer((anfrage, antwort) => {
    const pfad = new URL(anfrage.url, ort).pathname
    if (pfad === '/windows-' + chip + '.yml') return antwort.end(JSON.stringify(info))
    if (pfad !== '/' + ziel) return antwort.writeHead(404).end()
    versuch++
    if (versuch === 1) return antwort.destroy()
    antwort.writeHead(200, {'Content-Length': paket.length})
    antwort.end(versuch === 2 ? Buffer.alloc(paket.length) : paket)
  })
  t.after(async () => {
    server.closeAllConnections()
    await new Promise(fertig => server.close(fertig))
    await rm(ordner, {recursive: true, force: true, maxRetries: 5})
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const ort = 'http://127.0.0.1:' + server.address().port + '/'
  info.path = info.files[0].url = ort + ziel
  const appUpdateConfigPath = join(ordner, 'app-update.yml')
  await writeFile(appUpdateConfigPath, JSON.stringify({provider: 'generic', channel: 'windows-' + chip,
    publisherName: ['Testverlag'], url: ort, updaterCacheDirName: 'test'}))
  const dienst = new NsisUpdater(null, {isPackaged: true, version: '0.0.1', name: 'Test',
    userDataPath: ordner, baseCachePath: ordner, appUpdateConfigPath, whenReady: async () => {}})
  dienst.logger = null
  dienst.autoDownload = false
  dienst.autoInstallOnAppQuit = false
  dienst.disableDifferentialDownload = true
  dienst.disableWebInstaller = true
  dienst._testOnlyOptions = {platform: 'win32'}
  dienst.httpExecutor = new ElectronHttpExecutor()
  dienst.httpExecutor.createRequest = (optionen, antwort) => {
    assert.equal(optionen.hostname, '127.0.0.1')
    assert.equal(Number(optionen.port), server.address().port)
    return request(optionen, antwort)
  }
  dienst.on('update-downloaded', () => bereit++)
  // Ausschließlich die Windows-Zertifikatsprüfung ist hier simuliert.
  dienst.verifyUpdateCodeSignature = async (namen, datei) => {
    assert.deepEqual(namen, ['Testverlag'])
    assert.deepEqual(await readFile(datei), paket)
    return ++pruefungen === 1 ? 'Fremder Herausgeber' : null
  }
  const ergebnis = await dienst.checkForUpdates()
  assert.equal(ergebnis.updateInfo.version, version)
  assert.equal(ergebnis.updateInfo.releaseName, mitteVersion)
  await assert.rejects(dienst.downloadUpdate(), /socket hang up|ECONNRESET/)
  await assert.rejects(dienst.downloadUpdate(), /checksum|sha512/i)
  await assert.rejects(dienst.downloadUpdate(), /Fremder Herausgeber/)
  assert.equal(bereit, 0)
  const [datei] = await dienst.downloadUpdate()
  assert.deepEqual(await readFile(datei), paket)
  assert.equal(versuch, 4)
  assert.equal(pruefungen, 2)
  assert.equal(bereit, 1)
})
