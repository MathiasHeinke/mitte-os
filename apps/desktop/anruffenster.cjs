const {BrowserWindow, desktopCapturer, dialog, ipcMain, shell, systemPreferences} = require('electron')
const {join} = require('node:path')
const {videoraum} = require('./adressen.cjs')

const mac = process.platform === 'darwin'
// Alle übrigen Rechte lehnt die App ab, auch wenn die Raumseite danach fragt.
const raumrechte = new Set(['media', 'display-capture', 'fullscreen', 'speaker-selection', 'clipboard-sanitized-write'])
const freigabeseite = 'mitte-app://lokal/freigabe.html'

// Videoanrufe laufen in einem eigenen Fenster. Kamera, Mikrofon und Bildschirm sind nur dort
// und nur auf der Raumseite von MITTE erreichbar. Der Arbeitsbereich bleibt daneben benutzbar.
function anruffenster({sitzung, ort, schutz, symbol, aufrufen, ausserhalb}) {
  let fenster, auswahl
  const offen = () => !!fenster && !fenster.isDestroyed()

  function oeffnen(url) {
    if (!videoraum(url, ort)) return
    if (offen()) {
      // Derselbe Raum läuft weiter. Ein anderer Anruf ersetzt den bisherigen.
      if (new URL(url).pathname !== URL.parse(fenster.webContents.getURL())?.pathname) laden(url)
      if (fenster.isMinimized()) fenster.restore()
      fenster.show()
      return
    }
    fenster = new BrowserWindow({
      title: 'Mitte Video', width: 1040, height: 720, minWidth: 380, minHeight: 420,
      backgroundColor: '#faf7ef', autoHideMenuBar: true, ...(symbol ? {icon: symbol()} : {}),
      webPreferences: {...schutz, session: sitzung, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false}
    })
    const web = fenster.webContents
    const zurueck = url => {
      if (videoraum(url, ort)) return laden(url)
      // Links zu Nachrichten oder Terminen gehören in das Hauptfenster.
      if (!aufrufen(url)) ausserhalb(url)
    }
    web.setWindowOpenHandler(({url}) => {
      zurueck(url)
      return {action: 'deny'}
    })
    web.on('will-navigate', e => {
      if (videoraum(e.url, ort)) return
      e.preventDefault()
      zurueck(e.url)
      fenster.close()
    })
    // Ohne gültige Sitzung leitet der Dienst zur Anmeldung. Sie bleibt im Hauptfenster.
    web.on('will-redirect', e => {
      if (!e.isMainFrame || videoraum(e.url, ort)) return
      e.preventDefault()
      zurueck(ort + '/os/')
      fenster.close()
    })
    web.on('did-fail-load', (_e, code, _text, _url, hauptseite) => {
      if (hauptseite && code !== -3) nichtErreichbar()
    })
    web.on('did-navigate', (_e, _url, status) => { if (status >= 400) nichtErreichbar() })
    fenster.on('closed', () => { fenster = undefined })
    laden(url)
  }
  function laden(url) {
    fenster.webContents.loadURL(url).catch(() => {})
  }
  function nichtErreichbar() {
    if (!offen()) return
    const f = fenster
    dialog.showMessageBox(f, {type: 'info', message: 'Der Anruf ist nicht erreichbar.',
      detail: 'Prüfe deine Internetverbindung oder rufe noch einmal an.', buttons: ['Schließen']})
      .then(() => { if (!f.isDestroyed()) f.close() }, () => {})
  }

  function imRaum(inhalt, adresse, hauptseite) {
    return offen() && inhalt === fenster.webContents && hauptseite !== false && videoraum(adresse, ort) &&
      videoraum(inhalt.getURL(), ort)
  }
  function erlaubt(inhalt, recht, details) {
    return raumrechte.has(recht) && imRaum(inhalt, details?.requestingUrl || inhalt?.getURL(), details?.isMainFrame)
  }
  async function anfragen(inhalt, recht, details) {
    if (!erlaubt(inhalt, recht, details)) return false
    if (!mac || recht !== 'media') return true
    // macOS fragt einmal je Gerät. Danach entscheidet die Einstellung im System.
    let frei = true
    for (const art of details.mediaTypes ?? []) {
      const geraet = art === 'video' ? 'camera' : 'microphone'
      if (await systemPreferences.askForMediaAccess(geraet)) continue
      frei = false
      void systemhinweis(geraet)
    }
    return frei
  }
  async function systemhinweis(geraet) {
    if (!offen()) return
    const [name, bereich] = {camera: ['die Kamera', 'Camera'], microphone: ['das Mikrofon', 'Microphone'],
      screen: ['die Bildschirmaufnahme', 'ScreenCapture']}[geraet]
    const {response} = await dialog.showMessageBox(fenster, {
      message: 'Mitte darf ' + name + ' noch nicht verwenden.',
      detail: 'Erlaube den Zugriff in den Systemeinstellungen unter „Datenschutz & Sicherheit“. Starte Mitte danach neu, falls macOS dazu auffordert.',
      buttons: ['Systemeinstellungen öffnen', 'Schließen'], defaultId: 0, cancelId: 1
    })
    if (response === 0) shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_' + bereich).catch(() => {})
  }

  // Nacheinander, weil eine gemeinsame Abfrage unter Linux gelegentlich leer zurückkommt.
  async function quellenLesen() {
    const quellen = []
    for (const art of ['screen', 'window']) {
      quellen.push(...await desktopCapturer.getSources({types: [art], thumbnailSize: {width: 320, height: 200}}).catch(() => []))
    }
    return quellen
  }

  // Ab macOS 15 zeigt das System seine eigene Auswahl. Sonst listet Mitte Bildschirme und Fenster.
  async function quelleWaehlen() {
    if (auswahl) return
    const eltern = fenster
    auswahl = 'laden'
    try {
      const quellen = await quellenLesen()
      if (mac && (!quellen.length || systemPreferences.getMediaAccessStatus('screen') === 'denied')) return void systemhinweis('screen')
      if (eltern.isDestroyed()) return
      if (!quellen.length) return void dialog.showMessageBox(eltern, {type: 'info', message: 'Es wurde kein Bildschirm gefunden.',
        detail: 'Versuche es noch einmal.', buttons: ['Schließen']}).catch(() => {})
      const f = auswahl = new BrowserWindow({
        parent: eltern, modal: true, show: false, width: 720, height: 520, minimizable: false, maximizable: false,
        title: 'Bildschirm teilen', backgroundColor: '#faf7ef', autoHideMenuBar: true,
        webPreferences: {...schutz, preload: join(__dirname, 'freigabebruecke.cjs')}
      })
      f.webContents.on('will-navigate', e => e.preventDefault())
      f.webContents.setWindowOpenHandler(() => ({action: 'deny'}))
      return await new Promise(resolve => {
        const empfangen = (e, aktion, id) => {
          if (e.sender !== f.webContents || e.senderFrame?.url !== freigabeseite) return
          if (aktion === 'bereit') {
            e.sender.send('quellen', quellen.map(q => ({id: q.id, name: q.name, bild: q.thumbnail.isEmpty() ? '' : q.thumbnail.toDataURL()})))
            f.show()
            return
          }
          // Nur die gerade angezeigten Quellen sind wählbar.
          resolve(aktion === 'teilen' ? quellen.find(q => q.id === id) : undefined)
          f.close()
        }
        ipcMain.on('freigabe', empfangen)
        f.on('closed', () => {
          ipcMain.off('freigabe', empfangen)
          resolve(undefined)
        })
        f.loadURL(freigabeseite).catch(() => f.close())
      })
    } finally { auswahl = undefined }
  }
  sitzung.setDisplayMediaRequestHandler(async (anfrage, antwort) => {
    const {frame} = anfrage
    let quelle
    if (offen() && frame && frame === fenster.webContents.mainFrame && videoraum(frame.url, ort)) {
      quelle = await quelleWaehlen().catch(() => undefined)
    }
    try {
      antwort(quelle && offen() ? {video: quelle} : null)
    } catch { /* Das Anruffenster wurde während der Auswahl geschlossen. */ }
  }, {useSystemPicker: true})

  return {oeffnen, erlaubt, anfragen, schliessen() { if (offen()) fenster.close() }}
}

module.exports = {anruffenster}
