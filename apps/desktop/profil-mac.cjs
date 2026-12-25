const {execFileSync} = require('node:child_process')
const {statSync, rmSync, lstatSync} = require('node:fs')
const {join, dirname} = require('node:path')

const merkmal = 'de.mitte.aktualisierung'

// Die Datei im Paket bleibt beim Ändern des Finder-Symbols unverändert.
// Nur das ZIP für den automatischen Wechsel trägt das zusätzliche Merkmal.
function installation(programm, version) {
  const datei = join(dirname(programm), '..', 'Info.plist')
  const {ino, birthtimeNs} = statSync(datei, {bigint: true})
  return {kennung: ino + '-' + birthtimeNs, version, datei}
}

function neuInstalliert(stand, bisher) {
  if (stand.kennung === bisher?.kennung) return false
  if (bisher?.version === stand.version) return true
  try {
    return execFileSync('/usr/bin/xattr', ['-p', merkmal, stand.datei], {encoding: 'utf8', stdio: 'pipe'}).trim() !== stand.version
  } catch {
    return true
  }
}

// Auch beim Wechsel von MITTE OS darf nach dem Zurücksetzen kein früheres
// Profil wieder aktiv werden. Testprofile bleiben strikt auf sich beschränkt.
function profilordner(basis, profil) {
  const ordner = [join(basis, 'Mitte'), join(basis, 'MITTE OS')]
  return ordner.includes(profil) ? ordner : [profil]
}

async function zuruecksetzen({sitzung, basis, profil, standardSymbol}) {
  await sitzung.closeAllConnections()
  await sitzung.clearData()
  await sitzung.clearAuthCache()
  await sitzung.clearCache()
  await sitzung.cookies.flushStore()
  for (const ordner of profilordner(basis, profil)) {
    if (!lstatSync(ordner, {throwIfNoEntry: false})?.isDirectory()) continue
    for (const name of ['einstellungen.json', 'einstellungen.json.neu', 'symbol-auswaehlen']) {
      rmSync(join(ordner, name), {force: true})
    }
    // Nur die unbenutzte Partition darf auf Dateiebene entfernt werden.
    const partitionen = join(ordner, 'Partitions')
    if (ordner !== profil && lstatSync(partitionen, {throwIfNoEntry: false})?.isDirectory()) {
      rmSync(join(partitionen, 'mitte-os'), {recursive: true, force: true})
    }
  }
  await standardSymbol()
}

module.exports = {merkmal, installation, neuInstalliert, zuruecksetzen}
