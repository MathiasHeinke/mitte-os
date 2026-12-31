const {join, dirname} = require('node:path')
const {existsSync, readFileSync} = require('node:fs')
const {execFile} = require('node:child_process')

// Das Dock verwendet nach dem Beenden das Finder-Symbol der installierten App.
function finderSymbol(programm, nummer, gewaehlt = false) {
  const ordner = dirname(programm)
  const vorhanden = existsSync(join(ordner, '..', '..', 'Icon\r'))
  const standard = nummer === '6'
  if (standard ? !vorhanden || !gewaehlt : vorhanden && !gewaehlt) return Promise.resolve()
  const bild = standard ? null : readFileSync(join(__dirname, 'medien', nummer + '.png'))
  return new Promise((ok, fehler) => {
    const helfer = execFile(join(ordner, 'Mitte-Symbol'), [standard ? 'standard' : 'setzen'],
      {timeout: 8000}, err => err ? fehler(err) : ok())
    helfer.stdin.on('error', fehler)
    helfer.stdin.end(bild)
  })
}

module.exports = {finderSymbol}
