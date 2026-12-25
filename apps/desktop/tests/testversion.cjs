const {existsSync} = require('node:fs')
const {join, resolve} = require('node:path')

const pfad = resolve(process.env.MITTE_TEST_APP || join(__dirname, '..'))
// Die ausgelieferten Windows-Betas 1 und 2 sowie ältere Macs öffnen direkt die Anmeldung.
const symbolwahl = existsSync(join(pfad, 'profil.cjs')) ||
  (process.platform === 'darwin' && existsSync(join(pfad, 'profil-mac.cjs')))

module.exports = {pfad, symbolwahl}
