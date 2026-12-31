const {execFileSync} = require('node:child_process')
const {statSync} = require('node:fs')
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

module.exports = {merkmal, installation, neuInstalliert, profilordner}
