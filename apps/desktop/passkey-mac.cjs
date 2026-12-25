const {intern} = require('./adressen.cjs')

function anmeldeseite(url, ort) {
  return intern(url, ort) && ['/anmelden', '/zweiter-faktor'].includes(new URL(url).pathname)
}

// Die Abfrage ist immer für mitte.de, ohne eingeschränkte Liste von Konten.
function gueltig(optionen) {
  const wert = optionen?.challenge
  return optionen?.rpId === 'mitte.de' && optionen.userVerification === 'required' &&
    (optionen.allowCredentials === undefined || (Array.isArray(optionen.allowCredentials) && !optionen.allowCredentials.length)) &&
    typeof wert === 'string' && /^[\w-]{43}$/.test(wert) && Buffer.from(wert, 'base64url').toString('base64url') === wert
}

// Den Nachweis unverändert kodieren. Die eigentliche Prüfung bleibt im Dienst.
function antwort(daten, challenge) {
  if (!daten) return {fehler: 'abbruch'}
  const {clientDataJSON, authenticatorData, signature, userHandle} = daten
  if (![daten.id, clientDataJSON, authenticatorData, signature, userHandle].every(wert =>
    Buffer.isBuffer(wert) && wert.length)) return {fehler: 'bestaetigung'}
  const quelle = JSON.parse(clientDataJSON.toString('utf8'))
  // Im ersten Flag-Byte müssen Anwesenheit (1) und Benutzerprüfung (4) gesetzt sein.
  if (quelle.type !== 'webauthn.get' || quelle.origin !== 'https://mitte.de' ||
      quelle.challenge !== challenge || quelle.crossOrigin || authenticatorData.length < 37 ||
      (authenticatorData[32] & 5) !== 5) return {fehler: 'bestaetigung'}
  const id = daten.id.toString('base64url')
  const response = {}
  for (const [name, wert] of Object.entries({clientDataJSON, authenticatorData, signature, userHandle})) {
    response[name] = wert.toString('base64url')
  }
  return {passkey: {id, rawId: id, type: 'public-key', clientExtensionResults: {}, response}}
}

function anmelden({ipcMain, web, fenster, laden, sichtbar, ort}) {
  let abbrechen
  function stoppen() {
    abbrechen?.()
  }
  const erlaubt = e => !web.isDestroyed() && e.sender === web && e.senderFrame &&
    e.senderFrame === web.mainFrame && anmeldeseite(e.senderFrame.url, ort)
  web.on('did-start-navigation', details => {
    if (details.isMainFrame && !details.isSameDocument) stoppen()
  })
  web.on('render-process-gone', stoppen)
  web.on('destroyed', stoppen)
  fenster.on('hide', stoppen)
  ipcMain.on('passkey-abbrechen', e => { if (erlaubt(e)) stoppen() })
  ipcMain.handle('passkey', async (e, optionen) => {
    if (abbrechen || !erlaubt(e) || !sichtbar() || !fenster.isFocused() || !gueltig(optionen)) return {fehler: 'anfrage'}
    const frame = e.senderFrame
    let frist
    try {
      const mac = laden()
      const daten = await new Promise(fertig => {
        abbrechen = () => { fertig(null); mac.abbrechen() }
        frist = setTimeout(stoppen, 90000)
        mac.start(Buffer.from(optionen.challenge, 'base64url'), fertig)
      })
      if (!erlaubt(e) || web.mainFrame !== frame || !sichtbar()) return {fehler: 'abbruch'}
      return antwort(daten, optionen.challenge)
    } catch {
      return {fehler: 'anfrage'}
    } finally {
      clearTimeout(frist)
      abbrechen = undefined
    }
  })
  return stoppen
}

module.exports = {anmelden, antwort, gueltig}
