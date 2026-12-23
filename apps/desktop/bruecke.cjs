const {contextBridge, ipcRenderer} = require('electron')

contextBridge.exposeInMainWorld('mitte', {
  bereit(empfangen) {
    ipcRenderer.on('zustand', (_ereignis, wert) => empfangen(wert))
    ipcRenderer.send('fenster', 'bereit')
  },
  vorschau: nummer => ipcRenderer.send('fenster', 'vorschau', nummer),
  auswahl: nummer => ipcRenderer.send('fenster', 'symbol', nummer),
  abbrechen: () => ipcRenderer.send('fenster', 'abbrechen'),
  wiederholen: () => ipcRenderer.send('fenster', 'wiederholen'),
  neustart: () => ipcRenderer.send('fenster', 'neustart')
})
