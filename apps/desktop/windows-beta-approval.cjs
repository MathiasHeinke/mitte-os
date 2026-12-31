const {createHash} = require('node:crypto')
const {execFileSync} = require('node:child_process')
const {readFileSync, writeFileSync} = require('node:fs')
const {join} = require('node:path')
const {version, mitteVersion, beta} = require('../windows/package.json')
const {kanal, angebot} = require('./windows-beta.cjs')

const quelle = join(__dirname, '../windows')
const ziel = join(__dirname, 'ausgabe/windows/Beta')
const schluessel = readFileSync(join(quelle, 'update-pruefschluessel.txt'), 'utf8').trim()
const daten = {kanal, version, mitteVersion, beta}
const summen = []
for (const chip of ['x64', 'arm64']) {
  const name = 'Mitte-' + mitteVersion + '-' + chip + '.exe'
  const paket = readFileSync(join(ziel, chip, name))
  daten[chip] = {size: paket.length, sha512: createHash('sha512').update(paket).digest('base64')}
  summen.push(createHash('sha256').update(paket).digest('hex') + '  ' + name)
}
const inhalt = JSON.stringify(daten)
const signatur = execFileSync('pwsh.exe', ['-NoProfile', '-NonInteractive', '-File', join(quelle, 'update-signieren.ps1')],
  {input: inhalt, windowsHide: true, encoding: 'utf8'}).trim()
const liste = JSON.stringify({inhalt, signatur}) + '\n'
for (const chip of ['x64', 'arm64']) console.log(angebot(liste, chip, schluessel).path)
writeFileSync(join(ziel, 'mitte-windows.json'), liste)
writeFileSync(join(ziel, 'SHA256SUMS.txt'), summen.join('\n') + '\n')
