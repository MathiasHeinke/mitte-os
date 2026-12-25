const {build} = require('electron-builder')
const {execFileSync, spawn} = require('node:child_process')
const {mkdtempSync, createReadStream, statSync, existsSync, readFileSync, rmSync, realpathSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {createHash} = require('node:crypto')
const {createServer} = require('node:http')
const {setTimeout: warten} = require('node:timers/promises')
const {once} = require('node:events')
const assert = require('node:assert/strict')
const {einstellungen, aktualisierungsarchiv} = require('../paket.cjs')
const {installation, neuInstalliert} = require('../profil-mac.cjs')
const {verzeichnis} = require('../aktualisierung.cjs')
const {version: zielversion, mitteVersion} = require('../package.json')
const {finderSymbol} = require('../symbol.cjs')
// Mit eigener Programmkennung die letzte öffentliche Version aktualisieren.
const ausgangsversion = '0.2.2'

async function wechsel() {
  const ordner = realpathSync(mkdtempSync(join(tmpdir(), 'mitte-wechsel-')))
  const zip = join(ordner, 'wechsel.zip'), verlauf = join(ordner, 'verlauf')
  let daten
  const server = createServer((anfrage, antwort) => {
    if (anfrage.url === '/version.json') {
      antwort.writeHead(200, {'Content-Type': 'application/json'})
      antwort.end(JSON.stringify(daten))
    } else if (anfrage.url === '/wechsel.zip') {
      antwort.writeHead(200, {'Content-Type': 'application/zip', 'Content-Length': statSync(zip).size})
      createReadStream(zip).pipe(antwort)
    } else antwort.writeHead(404).end()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const ort = 'http://127.0.0.1:' + server.address().port
  const name = 'Mitte Wechseltest'
  async function versionErstellen(version) {
    const ausgabe = join(ordner, version)
    const auftrag = einstellungen(process.arch, ausgabe)
    Object.assign(auftrag.config, {
      appId: 'de.mitte.wechseltest.' + process.pid,
      productName: name, protocols: [],
      extraMetadata: {main: 'tests/wechsel-start.cjs', version, pruefung: {ordner, ort, zielversion}}
    })
    auftrag.config.files.push('tests/wechsel-start.cjs')
    await build(auftrag)
    const programm = join(ausgabe, process.arch === 'arm64' ? 'mac-arm64' : 'mac', name + '.app')
    execFileSync('codesign', ['--verify', '--deep', '--strict', programm])
    return programm
  }
  try {
    const neu = await versionErstellen(zielversion)
    aktualisierungsarchiv(neu, zip, zielversion)
    assert.ok(neuInstalliert(installation(join(neu, 'Contents/MacOS', name), zielversion)))
    const hash = createHash('sha256')
    for await (const teil of createReadStream(zip)) hash.update(teil)
    daten = verzeichnis(zielversion, process.arch, hash.digest('hex'), statSync(zip).size, mitteVersion)
    daten.releases[0].updateTo.url = ort + '/wechsel.zip'
    const alt = await versionErstellen(ausgangsversion)
    const programm = join(alt, 'Contents', 'MacOS', name)
    const symbol = join(alt, 'Icon\r')
    const ressourcen = () => readFileSync(join(symbol, '..namedfork', 'rsrc'))
    await finderSymbol(programm, '2', true)
    const vorher = ressourcen()
    await finderSymbol(programm, '3', true)
    assert.notDeepEqual(ressourcen(), vorher)
    await finderSymbol(programm, '6', true)
    assert.equal(existsSync(symbol), false)
    execFileSync('codesign', ['--verify', '--deep', '--strict', alt])
    await finderSymbol(programm, '2', true)
    execFileSync('codesign', ['--verify', '--deep', alt])
    const lauf = spawn(programm, [], {stdio: 'inherit'})
    lauf.unref()
    for (let i = 0; i < 200; i++) {
      await warten(500)
      const stand = existsSync(verlauf) ? readFileSync(verlauf, 'utf8') : ''
      if (stand.includes('Fehler')) throw new Error(stand)
      if (!stand.includes('Profil übernommen')) continue
      assert.equal(stand, 'Start ' + ausgangsversion + '\nGeladen\nKlick\nNeustart\nStart ' + zielversion + '\nProfil übernommen\n')
      await warten(1000)
      assert.equal(neuInstalliert(installation(programm, zielversion)), false, 'Automatisches Update erkannt')
      await finderSymbol(programm, '2')
      assert.ok(ressourcen().length > 0)
      execFileSync('codesign', ['--verify', '--deep', alt])
      await finderSymbol(programm, '6', true)
      execFileSync('codesign', ['--verify', '--deep', '--strict', alt])
      console.log(stand)
      await warten(1000)
      rmSync(ordner, {recursive: true, force: true})
      return
    }
    throw new Error('Versionswechsel fehlgeschlagen. Prüfordner ' + ordner)
  } finally { server.close() }
}
wechsel().catch(fehler => { console.error(fehler.message); process.exit(1) })
