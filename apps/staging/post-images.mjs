import sharp from 'sharp'
import { oeffentlicheUpdates, mitwirkende } from '../web/neuerungen.js'

// Pro öffentlichem GitHub-Konto höchstens eine Vorschau. Die Zuordnung und das
// aktuelle Foto bleiben auch bei einem Treffer im Zwischenspeicher überprüfbar.
export function beitragsbilder(pool,speicher) {
  const freigegeben=new Set(Object.keys(oeffentlicheUpdates().namen).map(name=>name.toLowerCase()))
  const bilder=new Map()
  return async kennung=>{
    if (!freigegeben.has(kennung)) return
    // Ohne Fotofreigabe ausschließlich den öffentlichen Anfangsbuchstaben verwenden.
    if (mitwirkende[kennung]?.nurInitiale) {
      const zeichen=mitwirkende[kennung].name[0].toUpperCase()
      if (!/^[A-Z]$/.test(zeichen)) return
      if (!bilder.has(kennung)) {
        const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96">
          <rect width="96" height="96" fill="#16754c"/>
          <text x="48" y="67" text-anchor="middle" fill="white" font-family="sans-serif" font-size="54">${zeichen}</text></svg>`
        const vorschau=await sharp(Buffer.from(svg)).webp().toBuffer()
        bilder.set(kennung,{vorschau})
      }
      return bilder.get(kennung).vorschau
    }
    if (!speicher) return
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
