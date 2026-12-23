// Wird ausschließlich in den zwei getrennten, lokal signierten Prüf-Apps mitgeliefert.
const {app, autoUpdater, BrowserWindow} = require('electron')
const {appendFileSync, mkdirSync, writeFileSync} = require('node:fs')
const {join} = require('node:path')
const {pruefung} = require('../package.json')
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
if (app.getVersion() === pruefung.zielversion) {
  app.whenReady().then(() => app.quit())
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
  writeFileSync(join(vorher, 'einstellungen.json'), JSON.stringify({hinweise: false}))
  require('../hauptprozess.cjs')
  if (app.getPath('userData') !== vorher || app.getPath('sessionData') !== vorher) {
    notiz('Fehler beim Übernehmen des bisherigen Profils')
    app.exit(1)
  }
  const timer = setInterval(async () => {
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
