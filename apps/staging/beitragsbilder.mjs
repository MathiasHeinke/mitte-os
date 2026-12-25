import sharp from 'sharp'
import { oeffentlicheUpdates } from '../web/neuerungen.js'

// Pro öffentlichem GitHub-Konto höchstens eine Vorschau. Die Zuordnung und das
// aktuelle Foto bleiben auch bei einem Treffer im Zwischenspeicher überprüfbar.
export function beitragsbilder(pool,speicher) {
  const freigegeben=new Set(Object.keys(oeffentlicheUpdates().namen).map(name=>name.toLowerCase()))
  const bilder=new Map()
  return async kennung=>{
    if (!speicher || !freigegeben.has(kennung)) return
    const {rows:[foto]}=await pool.query(`SELECT b.pfad FROM mitte.konto k
      JOIN mitte.eintrag p ON p.bereich='profil' AND p.autor=k.id
      JOIN mitte.bild b ON b.bereich=p.bereich AND b.eintrag=p.id AND b.id=p.inhalt->>'foto'
      WHERE k.aktiv AND k.uid IS NOT NULL AND k.beitragskonto=$1`,[kennung])
    if (!foto) {
      bilder.delete(kennung)
      return
    }
    const alt=bilder.get(kennung)
    if (alt?.pfad===foto.pfad) return alt.vorschau
    const vorschau=speicher.lesen(foto.pfad).then(daten=>
      sharp(daten,{limitInputPixels:1024*1024}).resize(96,96).webp({quality:85}).toBuffer())
    bilder.set(kennung,{pfad:foto.pfad,vorschau})
    try { return await vorschau }
    catch (fehler) {
      if (bilder.get(kennung)?.vorschau===vorschau) bilder.delete(kennung)
      throw fehler
    }
  }
}
