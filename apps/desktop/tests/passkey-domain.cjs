const {resolve} = require('node:path')
const {pruefen} = require('../apple-profil.cjs')

// Getrennt von den lokalen Anmeldetests. Nur die beiden öffentlichen Dateien abrufen.
async function abgleichen() {
  const chip = process.argv[2] || process.arch
  const programm = resolve('ausgabe', chip, chip === 'arm64' ? 'mac-arm64' : 'mac', 'Mitte.app')
  const kennung = pruefen(programm)
  for (const adresse of ['https://mitte.de/.well-known/apple-app-site-association',
    'https://app-site-association.cdn-apple.com/a/v1/mitte.de']) {
    const antwort = await fetch(adresse, {redirect: 'error', signal: AbortSignal.timeout(15000)})
    const json = antwort.status === 200 && /^application\/json(?:;|$)/i.test(antwort.headers.get('content-type'))
    const apps = json && (await antwort.json()).webcredentials?.apps
    if (!Array.isArray(apps) || !apps.includes(kennung)) {
      throw new Error('Die Passkey-Zuordnung für die signierte App fehlt auf ' + adresse + ' (HTTP ' + antwort.status + ').')
    }
    console.log(new URL(adresse).host + ' bestätigt die Zuordnung der signierten App.')
  }
}
abgleichen().catch(fehler => { console.error(fehler.message); process.exitCode = 1 })
