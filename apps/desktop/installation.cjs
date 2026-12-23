const {readFileSync, mkdirSync} = require('node:fs')
const {join, resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const {execFileSync} = require('node:child_process')
const {productName} = require('./package.json')
const {chromium} = require('playwright-core')

// Positionen in Finder-Punkten. Die Mitte des Pfeils liegt zwischen beiden Symbolen.
const groesse = {width: 660, height: 424}
async function gestaltung(ausgabe) {
  const ordner = join(ausgabe, 'Installation')
  const satz = join(ordner, 'Laufwerk.iconset')
  const hintergrund = join(ordner, 'Installation.png')
  const symbol = join(ordner, 'Laufwerk.icns')
  mkdirSync(satz, {recursive: true})
  const browser = await chromium.launch({channel: 'chrome', headless: true})
  try {
    for (const faktor of [1, 2]) {
      const seite = await browser.newPage({viewport: groesse, deviceScaleFactor: faktor})
      await seite.goto(pathToFileURL(resolve('../macos/Installation.html')).href)
      await seite.evaluate(() => document.fonts.ready)
      await seite.screenshot({path: faktor === 1 ? hintergrund : join(ordner, 'Installation@2x.png')})
      await seite.close()
    }
    const marke = readFileSync('../../design/app-symbol/auswahl/6-Aussicht/MITTE OS.icon/Assets/Monogramm.svg', 'utf8')
    const platte = readFileSync('../macos/Laufwerk.svg', 'utf8').replace('<!-- Monogramm -->', () => marke)
    const seite = await browser.newPage()
    await seite.setContent('<style>body{margin:0}body>svg{width:100%;height:100%;display:block}</style>' + platte)
    for (const breite of [16, 32, 128, 256, 512]) {
      for (const faktor of [1, 2]) {
        const mass = breite * faktor
        const name = 'icon_' + breite + 'x' + breite + (faktor === 2 ? '@2x' : '') + '.png'
        await seite.setViewportSize({width: mass, height: mass})
        await seite.screenshot({path: join(satz, name), omitBackground: true})
      }
    }
  } finally { await browser.close() }
  execFileSync('iconutil', ['-c', 'icns', '-o', symbol, satz])
  return {
    title: productName + ' installieren',
    background: hintergrund,
    icon: symbol,
    iconSize: 106, iconTextSize: 13,
    contents: [
      {x: 177, y: 198, type: 'file', name: productName + '.app'},
      {x: 483, y: 198, type: 'link', path: '/Applications'}
    ],
    format: 'ULFO',
    writeUpdateInfo: false
  }
}

module.exports = {gestaltung}
