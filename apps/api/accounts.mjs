import { profilPruefen } from './profil.mjs'
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { geraet, sitzungsdauer as dauer } from './sitzung.mjs'

const ableiten = promisify(scrypt)
const pruefwert = (passwort,salz) => ableiten(passwort,salz,64,{
  N:2**17, r:8, p:1, maxmem:192*1024*1024
})
const fingerabdruck = wert => createHash('sha256').update(wert).digest('hex')
const normal = wert => wert.trim().normalize('NFC').toLowerCase()
const fehler = (meldung,status=400) => ({meldung,status})

// Nur der Dienst hat Zugriff auf Anmeldedaten. Das gemeinsame Dokument
// enthält ausschließlich das für andere Mitglieder sichtbare Profil.
export function kontodienst(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS zugang (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, namensschluessel TEXT UNIQUE NOT NULL,
      mail TEXT UNIQUE NOT NULL, salz BLOB NOT NULL, pruefwert BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profil (
      konto INTEGER PRIMARY KEY REFERENCES zugang(id), foto TEXT NOT NULL, ort TEXT NOT NULL, beitrag TEXT NOT NULL,
      kontakt TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE IF NOT EXISTS sitzung (
      kennung TEXT PRIMARY KEY, konto INTEGER NOT NULL REFERENCES zugang(id),
      bis INTEGER NOT NULL
    );
  `)
  // Bestehende lokale Datenbanken erhalten die Spalte beim Start. Vorhandene Profile bleiben unverändert.
  if (!db.prepare('PRAGMA table_info(profil)').all().some(s=>s.name==='kontakt')) {
    db.exec("ALTER TABLE profil ADD COLUMN kontakt TEXT NOT NULL DEFAULT '{}'")
  }
  const spalten=db.prepare('PRAGMA table_info(sitzung)').all()
  for (const [feld,typ] of [['nummer','TEXT'],['geraet','TEXT'],['aktiv','INTEGER']]) {
    if (!spalten.some(s=>s.name===feld)) db.exec('ALTER TABLE sitzung ADD COLUMN '+feld+' '+typ)
  }
  for (const s of db.prepare('SELECT kennung FROM sitzung WHERE nummer IS NULL').all()) {
    db.prepare('UPDATE sitzung SET nummer=? WHERE kennung=?').run(randomUUID(),s.kennung)
  }
  const aktiv=db.prepare(`SELECT z.id, z.name, z.mail FROM sitzung s JOIN zugang z
    ON z.id=s.konto WHERE s.kennung=? AND s.bis>?`)
  const profil = konto => ({id:konto.id,name:konto.name,mail:konto.mail,verwaltung:konto.id===1})
  const mitglieder = () => db.prepare('SELECT z.id,z.name,p.ort,p.beitrag,p.foto,p.kontakt FROM zugang z LEFT JOIN profil p ON z.id=p.konto ORDER BY z.id').all().map(k=>({
    name:k.name,konto:k.id,status:'aktiv',verwaltung:k.id===1,ort:k.ort||'',...(k.foto?{foto:k.foto,beitrag:k.beitrag}:{}),
    ...(k.kontakt && k.kontakt!=='{}'?{kontakt:JSON.parse(k.kontakt)}:{})
  }))
  const versuche=[]
  let beschaeftigt=false

  function registrieren(name,mail,salz,wert,angaben) {
    db.exec('BEGIN IMMEDIATE')
    let fertig=false
    try {
      const stand=db.prepare('SELECT inhalt FROM arbeitsbereich WHERE id=1').get()
      const daten=JSON.parse(stand.inhalt)
      if (db.prepare('SELECT 1 FROM zugang WHERE mail=?').get(mail) ||
          daten?.konten.some(k=>k.mail && normal(k.mail)===mail)) {
        return fehler('Diese E-Mail-Adresse ist bereits vergeben. Melde dich an oder nutze eine andere Adresse.',409)
      }
      if (db.prepare('SELECT 1 FROM zugang WHERE namensschluessel=?').get(normal(name)) ||
          daten?.konten.some(k=>normal(k.name)===normal(name)) ||
          ['lea wagner','jonas weber','sara könig','david braun','paul berger','anna beispiel'].includes(normal(name))) {
        return fehler('Dieser Anzeigename ist schon vergeben. Ergänze zum Beispiel deinen Nachnamen.',409)
      }
      const {lastInsertRowid:id}=db.prepare('INSERT INTO zugang(name,namensschluessel,mail,salz,pruefwert) VALUES (?,?,?,?,?)')
        .run(name,normal(name),mail,salz,wert)
      const foto=randomBytes(8).toString('hex')
      const {ort,beitrag,puffer}=angaben
      db.prepare('INSERT INTO profil(konto,foto,ort,beitrag) VALUES(?,?,?,?)').run(id,foto,ort,beitrag)
      db.prepare('INSERT INTO bilder(id,format,inhalt) VALUES(?,?,?)').run(foto,'image/jpeg',puffer)
      if (daten) {
        daten.konten.push({name,konto:id,status:'aktiv',verwaltung:id===1,ort,beitrag,foto})
        db.prepare('UPDATE arbeitsbereich SET inhalt=?,version=version+1 WHERE id=1').run(JSON.stringify(daten))
      }
      db.exec('COMMIT')
      fertig=true
      return {id}
    } finally {
      if (!fertig) db.exec('ROLLBACK')
    }
  }

  async function anmelden(neu,felder) {
    if (['name','mail','passwort'].some(k=>felder.has(k) && typeof felder.get(k)!=='string')) return fehler('Bitte überprüfe deine Angaben.')
    const name=(felder.get('name') || '').trim().normalize('NFC').replace(/\s+/g,' ')
    const mail=normal(felder.get('mail') || '')
    const passwort=felder.get('passwort') || ''
    if (neu && (!name || name.length>48 || /[\u0000-\u001f]/.test(name))) return fehler('Gib einen Anzeigenamen mit höchstens 48 Zeichen ein.')
    if (mail.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return fehler('Gib eine gültige E-Mail-Adresse ein.')
    if (neu && (Array.from(passwort).length<12 || !passwort.trim())) return fehler('Verwende ein Testpasswort mit mindestens 12 Zeichen.')
    if (!passwort || passwort.length>256) return fehler('Gib ein Passwort mit höchstens 256 Zeichen ein.')
    const angaben=neu?await profilPruefen(Object.fromEntries(felder)):null
    if (angaben?.fehler) return fehler(angaben.fehler)
    const jetzt=Date.now()
    while (versuche.length && versuche[0]<jetzt-60000) versuche.shift()
    if (beschaeftigt || versuche.length>=15) return fehler('Zu viele Versuche. Bitte warte kurz und versuche es erneut.',429)
    versuche.push(jetzt)
    beschaeftigt=true
    try {
      const konto=neu?null:db.prepare('SELECT id,salz,pruefwert FROM zugang WHERE mail=?').get(mail)
      const salz=konto?.salz || randomBytes(16)
      const wert=await pruefwert(passwort,salz)
      if (neu) return registrieren(name,mail,salz,wert,angaben)
      if (!konto || !timingSafeEqual(wert,konto.pruefwert)) return fehler('E-Mail-Adresse oder Passwort stimmt nicht.',401)
      return {id:konto.id}
    } finally {
      beschaeftigt=false
    }
  }

  function sitzung(anfrage,antwort) {
    const schluessel='mitte_os_'+anfrage.socket.localPort
    const keks=(anfrage.headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith(schluessel+'='))
    const token=keks?.slice(schluessel.length+1)
    const bisher=token && fingerabdruck(token)
    const konto=bisher && aktiv.get(bisher,Date.now())
    const name=geraet(anfrage.headers['user-agent'])
    const liste=()=>db.prepare(`SELECT nummer,geraet,aktiv,kennung=? AS aktuell FROM sitzung
      WHERE konto=? AND bis>? ORDER BY aktuell DESC, aktiv DESC`).all(bisher,konto.id,Date.now())
      .map(e=>({...e,aktuell:!!e.aktuell}))
    const beenden=nummer=>db.prepare('DELETE FROM sitzung WHERE konto=? AND kennung<>? AND nummer=? AND bis>?')
      .run(konto.id,bisher,nummer,Date.now()).changes===1
    function cookie(wert) {
      antwort.setHeader('Set-Cookie',`${schluessel}=${wert}; Path=/; Max-Age=${wert?dauer:0}; HttpOnly; SameSite=Strict`)
    }
    function verlaengern() {
      const jetzt=Date.now()
      if (!konto || !db.prepare('UPDATE sitzung SET bis=?,geraet=?,aktiv=? WHERE kennung=? AND bis>?')
        .run(jetzt+dauer*1000,name,jetzt,bisher,jetzt).changes) return false
      cookie(token)
      return true
    }
    function setzen(id) {
      if (bisher) db.prepare('DELETE FROM sitzung WHERE kennung=?').run(bisher)
      db.prepare('DELETE FROM sitzung WHERE bis<=?').run(Date.now())
      const wert=id?randomBytes(32).toString('hex'):''
      if (id) db.prepare('INSERT INTO sitzung(kennung,konto,bis,nummer,geraet,aktiv) VALUES (?,?,?,?,?,?)')
        .run(fingerabdruck(wert),id,Date.now()+dauer*1000,randomUUID(),name,Date.now())
      cookie(wert)
    }
    return {profil:konto && profil(konto),setzen,verlaengern,liste,beenden,gueltig:()=>bisher && !!aktiv.get(bisher,Date.now())}
  }
  return {sitzung,anmelden,mitglieder}
}
