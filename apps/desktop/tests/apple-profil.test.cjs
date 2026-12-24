const test = require('node:test')
const assert = require('node:assert/strict')
const {geeignet} = require('../apple-profil.cjs')

const kennung = '0123456789.de.mitte.os'
const domains = 'com.apple.developer.associated-domains'
const app = 'com.apple.application-identifier'

test('Nur ein gültiges Developer-ID-Profil für die eigene Mac-App darf Passkeys freischalten', () => {
  const profil = {
    Platform: ['OSX'], ProvisionsAllDevices: true, ExpirationDate: new Date(Date.now() + 60000),
    Entitlements: {[domains]: '*', [app]: kennung, 'com.apple.developer.team-identifier': '0123456789'}
  }
  const mitRechten = werte => geeignet({...profil, Entitlements: {...profil.Entitlements, ...werte}})
  assert.ok(geeignet(profil))
  assert.ok(mitRechten({[domains]: ['webcredentials:mitte.de']}))
  assert.ok(!mitRechten({[domains]: ['applinks:mitte.de']}))
  assert.ok(!mitRechten({[domains]: ['webcredentials:staging.mitte.de']}))
  assert.ok(!mitRechten({[app]: '0123456789.*'}))
  assert.ok(!mitRechten({[app]: '9876543210.de.mitte.os'}))
  assert.ok(!geeignet({...profil, Platform: ['iOS']}))
  assert.ok(!geeignet({...profil, ProvisionsAllDevices: false}))
  assert.ok(!geeignet({...profil, ExpirationDate: new Date(0)}))
})

test('Nur der öffentliche Apple-Pfad liefert die App-Kennung, ohne Cookies oder Weiterleitung', async () => {
  const {default: dienst} = await import('../../macos/zuordnung.mjs')
  const adresse = 'https://mitte.de/.well-known/apple-app-site-association'
  const anfrage = (url = adresse, method = 'GET', id = kennung) =>
    dienst.fetch(new Request(url, {method}), {MITTE_MAC_KENNUNG: id})
  const antwort = anfrage()
  assert.equal(antwort.status, 200)
  assert.equal(antwort.headers.get('Content-Type'), 'application/json')
  assert.equal(antwort.headers.get('Set-Cookie'), null)
  assert.deepEqual(await antwort.json(), {webcredentials: {apps: [kennung]}})
  assert.equal(await anfrage(adresse, 'HEAD').text(), '')
  assert.equal(anfrage(adresse, 'PUT').status, 405)
  assert.equal(anfrage(adresse, 'GET', 'andere.app').status, 503)
  assert.equal(anfrage(adresse.replace('mitte.de', 'staging.mitte.de')).status, 404)
  assert.equal(anfrage('https://mitte.de/os/').status, 404)
})
