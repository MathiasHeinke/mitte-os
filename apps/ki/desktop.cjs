// Nur der ungepackte Desktop-Client im ausdrücklich gestarteten KI-Betrieb.
// Kein Zugriff aus der Webseite, keine Sitzungsdaten in URL oder Argumenten.
const {app,session,Menu,MenuItem}=require('electron')
const {readFileSync}=require('node:fs')
let gast=false,zusaetzlich=''

async function einrichten(ort) {
  if(app.isPackaged || !/^http:\/\/127\.0\.0\.1:\d+$/.test(ort)) throw Error('Nur lokale Entwicklung.')
  const {cookie,ziel,zweitprofil,vorab}=JSON.parse(readFileSync(0,'utf8'))
  const [name,value]=cookie.split('=')
  if(name!=='mitte_os_'+new URL(ort).port || !/^[a-f0-9]{64}$/.test(value) ||
    !/^(?:projekt\/plattform\/fragen|aufgaben|aufgabe\/[a-z0-9-]+)$/.test(ziel)) throw Error('Ungültiger lokaler Start.')
  await session.fromPartition('persist:mitte-os').cookies.set({url:ort,name,value,path:'/',httpOnly:true,sameSite:'strict'})
  gast=zweitprofil===true
  zusaetzlich=vorab===true?'?ki=1':''
  if(ziel==='projekt/plattform/fragen') return ort+'/os/frage/profil?unterchat=1&aus=projekt/plattform/fragen'
  return ort+'/os/'+ziel+zusaetzlich
}

// Die native Aktion kennt ausschließlich die Nummer der offenen Aufgabe.
// Kein Befehl aus einem Renderer kann ein weiteres Profil öffnen.
function zusammen(ort,web) {
  if(!process.send) return
  process.on('message',ziel=>{
    // Auch beim Stopp des Starters regulär auf ungespeicherte Daten prüfen.
    if(ziel==='beenden') return app.quit()
    if(gast && typeof ziel==='string' && /^aufgabe\/[a-z0-9-]+$/.test(ziel))
      app.emit('open-url',{preventDefault(){}},'mitte://os/'+ziel+zusaetzlich)
  })
  if(gast) return
  const menue=Menu.getApplicationMenu()
  const fenster=menue?.items.find(i=>i.label==='Fenster')?.submenu
  if(!fenster) return
  fenster.append(new MenuItem({type:'separator'}))
  fenster.append(new MenuItem({label:'Zweites Testprofil öffnen',click:()=>{
    const url=URL.parse(web.getURL())
    if(url?.origin!==ort || !process.connected) return
    const id=/^\/os\/aufgabe\/([a-z0-9-]+)/.exec(url.pathname)?.[1]
    process.send(id && id!=='neu'?'aufgabe/'+id:'aufgabe/profilbild')
  }}))
  Menu.setApplicationMenu(menue)
}
module.exports={einrichten,zusammen}
