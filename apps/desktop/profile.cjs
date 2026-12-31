const {rmSync, lstatSync} = require('node:fs')
const {join} = require('node:path')

async function zuruecksetzen({sitzung, profil, ordnerliste = [profil], standardSymbol}) {
  await sitzung.closeAllConnections()
  await sitzung.clearData()
  await sitzung.clearAuthCache()
  await sitzung.clearCache()
  await sitzung.cookies.flushStore()
  for (const ordner of ordnerliste) {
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

module.exports = {zuruecksetzen}
