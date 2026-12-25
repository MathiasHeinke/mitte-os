const {createHash, createPublicKey, verify} = require('node:crypto')
const {EventEmitter} = require('node:events')
const {openSync, fstatSync, readSync, closeSync} = require('node:fs')
const {basename} = require('node:path')

const quelle = 'https://github.com/christianreber/mitte-os/releases/download/'
const kanal = 'mitte-windows-beta-v1'
const liste = quelle + 'windows-beta-aktuell/mitte-windows.json'

// Erst nach der Signaturprüfung die Nutzdaten auswerten. Keine URLs, Pfade
// oder Installationsoptionen aus der entfernten Datei übernehmen.
function angebot(text, chip, schluessel) {
  if (!['x64', 'arm64'].includes(chip) || !text || text.length > 16384) throw new Error('Ungültiger Windows-Kanal')
  const {inhalt, signatur} = JSON.parse(text)
  const key = createPublicKey({key: Buffer.from(schluessel, 'base64'), format: 'der', type: 'spki'})
  if (typeof inhalt !== 'string' || typeof signatur !== 'string' ||
      key.asymmetricKeyDetails?.namedCurve !== 'prime256v1' ||
      !verify('sha256', Buffer.from(inhalt), key, Buffer.from(signatur, 'base64'))) {
    throw new Error('Die Signatur der Windows-Version ist ungültig.')
  }
  const daten = JSON.parse(inhalt)
  const {version, mitteVersion, beta} = daten
  const {size, sha512} = daten[chip] || {}
  if (daten.kanal !== kanal || typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version) ||
      typeof mitteVersion !== 'string' || !/^\d+\.\d+\.\d+\.\d+$/.test(mitteVersion) ||
      !Number.isSafeInteger(beta) || beta < 1 || !Number.isSafeInteger(size) || size < 1 ||
      typeof sha512 !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(sha512)) {
    throw new Error('Die Windows-Version ist unvollständig.')
  }
  const url = quelle + 'windows-v' + mitteVersion + '-beta.' + beta + '/Mitte-' + mitteVersion + '-' + chip + '.exe'
  return {version, releaseName: mitteVersion, files: [{url, sha512, size}], path: url, sha512}
}

// Der Cache kann sich zwischen dem Download und dem Klick auf „Neu starten“ ändern.
function paketPruefen(datei, soll) {
  if (!datei || !soll || basename(datei) !== basename(soll.url)) throw new Error('Falscher Installer')
  const fd = openSync(datei, 'r')
  try {
    const hash = createHash('sha512')
    const block = Buffer.alloc(1024 * 1024)
    if (fstatSync(fd).size !== soll.size) throw new Error('Unvollständiger Installer')
    let n
    while ((n = readSync(fd, block)) > 0) hash.update(block.subarray(0, n))
    if (hash.digest('base64') !== soll.sha512) throw new Error('Ungültige Prüfsumme des Installers')
  } finally { closeSync(fd) }
}

function betadienst(dienst, Provider, chip, schluessel) {
  class Beta extends Provider {
    constructor(_optionen, _dienst, laufzeit) { super(laufzeit) }
    async getLatestVersion() {
      const url = new URL(liste)
      url.searchParams.set('zeit', Date.now())
      return angebot(await this.httpRequest(url), chip, schluessel)
    }
    resolveFiles(info) {
      return [{url: new URL(info.path), info: info.files[0]}]
    }
  }
  dienst.setFeedURL({provider: 'custom', updateProvider: Beta})
  dienst.allowDowngrade = false
  dienst.autoDownload = false
  dienst.autoInstallOnAppQuit = false
  dienst.disableDifferentialDownload = true
  dienst.disableWebInstaller = true
  let bereit
  const meldungen = new EventEmitter()
  dienst.on('error', fehler => meldungen.emit('error', fehler))
  meldungen.checkForUpdates = async () => {
    bereit = undefined
    const ergebnis = await dienst.checkForUpdates()
    if (!ergebnis?.isUpdateAvailable) return meldungen.emit('update-not-available')
    meldungen.emit('update-available')
    const [datei] = await dienst.downloadUpdate()
    const soll = ergebnis.updateInfo.files[0]
    paketPruefen(datei, soll)
    bereit = soll
    meldungen.emit('update-downloaded', ergebnis.updateInfo)
  }
  meldungen.quitAndInstall = () => {
    paketPruefen(dienst.installerPath, bereit)
    bereit = undefined
    dienst.quitAndInstall(true, true)
  }
  return meldungen
}

module.exports = {kanal, liste, angebot, betadienst}
