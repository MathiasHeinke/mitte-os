// Wird ausschließlich in den zwei getrennten, lokal signierten Prüf-Apps mitgeliefert.
const {app, autoUpdater, BrowserWindow, session} = require('electron')
const {appendFileSync, mkdirSync, writeFileSync, readFileSync} = require('node:fs')
const {join} = require('node:path')
const {pruefung} = require('../package.json')
// Wie in den Oberflächentests die Testsitzung vom persönlichen Schlüsselbund trennen.
app.commandLine.appendSwitch('use-mock-keychain')
const notiz = text => appendFileSync(join(pruefung.ordner, 'verlauf'), text + '\n')
// Den Profilwechsel ohne Zugriff auf die installierte App prüfen.
const vorher = join(pruefung.ordner, 'MITTE OS')
const nachher = join(pruefung.ordner, 'Mitte')
mkdirSync(vorher, {recursive: true})
mkdirSync(nachher, {recursive: true})
app.setPath('appData', pruefung.ordner)
app.setPath('userData', nachher)
app.setPath('sessionData', nachher)
notiz('Start ' + app.getVersion())
const datei = join(vorher, 'einstellungen.json')
const testseite = 'https://test.invalid/'
const partition = () => session.fromPartition('persist:mitte-os')
if (app.getVersion() === pruefung.zielversion) {
  // Noch vor dem Hauptprozess alle Netzabrufe des Arbeitsbereichs sperren.
  app.whenReady().then(() => {
    partition().webRequest.onBeforeRequest({urls: ['https://*/*']}, async (anfrage, antwort) => {
      antwort({cancel: true})
      if (anfrage.resourceType !== 'mainFrame') return
      const {symbol, hinweise, installation} = JSON.parse(readFileSync(datei, 'utf8'))
      const [keks] = await partition().cookies.get({url: testseite, name: 'sitzung'})
      if (symbol === '2' && hinweise === false && installation?.version === app.getVersion() &&
          keks?.value === 'test' && anfrage.url === 'https://mitte.de/os/') {
        notiz('Profil übernommen')
      } else notiz('Fehler beim Übernehmen von Einstellungen oder Sitzung')
      app.quit()
    })
  })
  require('../hauptprozess.cjs')
  setTimeout(() => { notiz('Fehler beim Öffnen des Arbeitsbereichs'); app.exit(1) }, 10000).unref()
} else {
  const festlegen = autoUpdater.setFeedURL.bind(autoUpdater)
  autoUpdater.setFeedURL = optionen => festlegen({...optionen, url: pruefung.ort + '/version.json'})
  autoUpdater.on('error', e => { notiz('Fehler ' + e.message); app.exit(1) })
  // Die native Bibliothek meldet mehrere Phasen des Beendens. Den Aufruf selbst zählen.
  const installieren = autoUpdater.quitAndInstall.bind(autoUpdater)
  autoUpdater.quitAndInstall = () => {
    notiz('Neustart')
    installieren()
  }
  autoUpdater.on('update-downloaded', () => notiz('Geladen'))
  writeFileSync(datei, JSON.stringify({hinweise: false}))
  require('../hauptprozess.cjs')
  if (app.getPath('userData') !== vorher || app.getPath('sessionData') !== vorher) {
    notiz('Fehler beim Übernehmen des bisherigen Profils')
    app.exit(1)
  }
  // Stand einer bisherigen App ohne Installationskennung mit eigener Testsitzung.
  const vorbereitet = app.whenReady().then(async () => {
    writeFileSync(datei, JSON.stringify({symbol: '2', hinweise: false}))
    await partition().cookies.set({url: testseite, name: 'sitzung', value: 'test',
      expirationDate: Date.now() / 1000 + 300, secure: true, httpOnly: true})
  })
  const timer = setInterval(async () => {
    await vorbereitet
    const fenster = BrowserWindow.getAllWindows()[0]
    if (!fenster || fenster.webContents.isLoading()) return
    const geklickt = await fenster.webContents.executeJavaScript(`(() => {
      const knopf = document.querySelector('#neustart:not([hidden])')
      if (!knopf) return false
      knopf.click()
      return true
    })()`, true)
    if (geklickt) { clearInterval(timer); notiz('Klick') }
  }, 200)
  setTimeout(() => { notiz('Fehler Zeitüberschreitung'); app.exit(1) }, 80000).unref()
}
