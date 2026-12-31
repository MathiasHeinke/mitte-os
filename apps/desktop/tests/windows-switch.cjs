// Nur auf dem kurzlebigen Prüfrechner. Ein eigener Testschlüssel autorisiert
// ausschließlich den dort bereits gebauten Installer für den lokalen Test.
const assert = require('node:assert/strict')
const {createHash, generateKeyPairSync, sign} = require('node:crypto')
const {execFileSync} = require('node:child_process')
const {createReadStream, readFileSync} = require('node:fs')
const {createServer, request} = require('node:http')
const {once} = require('node:events')
const {join, resolve} = require('node:path')
const {createRequire} = require('node:module')
const {kanal, liste, betadienst} = require('../windows-beta.cjs')
const {version, mitteVersion, beta} = require('../../windows/package.json')
const ausWindows = createRequire(require.resolve('../../windows/package.json'))
const {NsisUpdater, Provider} = ausWindows('electron-updater')
const {ElectronHttpExecutor} = ausWindows('electron-updater/out/electronHttpExecutor')

async function wechsel() {
  assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted')
  assert.equal(process.env.RUNNER_OS, 'Windows')
  const ordner = join(process.env.RUNNER_TEMP, 'Mitte-Test')
  const chip = process.env.RUNNER_ARCH === 'ARM64' ? 'arm64' : 'x64'
  const name = 'Mitte-' + mitteVersion + '-' + chip + '.exe'
  const quelle = resolve(__dirname, '../ausgabe/windows', chip, name)
  const paket = readFileSync(quelle)
  const {privateKey, publicKey} = generateKeyPairSync('ec', {namedCurve: 'prime256v1'})
  const inhalt = JSON.stringify({kanal, version, mitteVersion, beta,
    [chip]: {size: paket.length, sha512: createHash('sha512').update(paket).digest('base64')}})
  const signatur = sign('sha256', Buffer.from(inhalt), privateKey).toString('base64')
  const server = createServer((anfrage, antwort) => {
    if (anfrage.url === '/liste') return antwort.end(JSON.stringify({inhalt, signatur}))
    antwort.writeHead(200, {'Content-Length': paket.length})
    createReadStream(quelle).pipe(antwort)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    // Eine ältere Version melden und denselben geprüften Build als Update einspielen.
    const dienst = new NsisUpdater(null, {isPackaged: true, name: 'Test', version: '0.2.2',
      baseCachePath: ordner, userDataPath: ordner, whenReady: async () => {},
      appUpdateConfigPath: resolve(__dirname, '../../windows/beta.yml')})
    dienst.httpExecutor = new ElectronHttpExecutor()
    dienst.httpExecutor.createRequest = (optionen, antwort) => {
      assert.equal(optionen.hostname, 'github.com')
      const weg = optionen.path.split('?')[0]
      const abfrage = weg === new URL(liste).pathname
      if (!abfrage) assert.ok(weg.endsWith('/' + name))
      return request({hostname: '127.0.0.1', port: server.address().port, path: abfrage ? '/liste' : '/paket'}, antwort)
    }
    let installiert = false
    // Das Prüffenster steht nicht im Electron-Prozess. Auf den Abschluss der
    // Installation warten und die App nicht mit dem echten Webdienst starten.
    dienst.quitAndInstall = (still, neustart) => assert.ok(dienst.install(still, neustart))
    dienst.spawnLog = (datei, argumente) => {
      assert.deepEqual(argumente, ['--updated', '/S', '--force-run'])
      assert.ok(readFileSync(datei).equals(paket))
      execFileSync(datei, ['--updated', '/S'], {windowsHide: true, timeout: 120000})
      installiert = true
      return Promise.resolve(true)
    }
    const updates = betadienst(dienst, Provider, chip, publicKey.export({format: 'der', type: 'spki'}).toString('base64'))
    await updates.checkForUpdates()
    assert.equal(installiert, false)
    updates.quitAndInstall()
    assert.equal(installiert, true)
    console.log('Update mit lokalem Download und Windows-Installation geprüft.')
  } finally { server.close() }
}
wechsel().catch(fehler => { console.error(fehler); process.exitCode = 1 })
