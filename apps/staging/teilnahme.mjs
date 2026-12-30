import {sitzungPruefen,transaktion} from './daten.mjs'
import {pruefe} from './regeln.mjs'
import {z} from 'zod'
import {fassung,wortlaut,wirksam,zugangPruefen} from './einwilligung.mjs'
export {fassung,wortlaut}
export function teilnahmeFelder() {
  return `<label class="teilnahme-wahl"><input type="checkbox" name="regeln" value="${fassung}" required>
    <span>Ich akzeptiere die <a target="_blank" rel="noopener" href="/teilnahme/">Teilnahmeregeln</a>. Die <a href="/datenschutz/" target="_blank" rel="noopener">Datenschutzhinweise</a> habe ich gelesen.</span></label>
    <label class="teilnahme-wahl"><input type="checkbox" name="meinungen" value="${fassung}" required>
    <span>${wortlaut} Für den Arbeitsbereich ist diese Einwilligung erforderlich. Du kannst sie jederzeit unter „Sicherheit“ oder per E-Mail widerrufen. Danach bleiben Kontosicherheit, Kontolöschung und Abmeldung zugänglich.</span></label>`
}

const eintrag=aktiv=>({fassung,aktiv,zeit:new Date().toISOString()})
export function beiAnmeldung(felder) {
  return {regeln:{fassung,zeit:new Date().toISOString()},meinungen:felder.meinungen===fassung?[eintrag(true)]:[]}
}

export function teilnahmeAendern(pool,profil,eingabe) {
  return transaktion(pool,async db=>{
    pruefe(!profil.freigabe,403)
    await db.query('SELECT version FROM mitte.stand FOR UPDATE')
    await sitzungPruefen(db,profil)
    if (eingabe?.aktion==='widerruf-geprueft') {
      pruefe(profil.verwaltung,403)
      await zugangPruefen(db,profil)
      const w=z.strictObject({aktion:z.literal('widerruf-geprueft'),konto:z.int().positive(),zeit:z.iso.datetime(),bestaetigt:z.literal(true)}).parse(eingabe)
      const r=await db.query(`UPDATE mitte.konto SET teilnahme=teilnahme-'offen' WHERE id=$1 AND teilnahme->>'offen'=$2`,[w.konto,w.zeit])
      pruefe(r.rowCount,409)
      await db.query('UPDATE mitte.stand SET version=version+1')
      return {erledigt:true}
    }
    const f=z.strictObject({fassung:z.literal(fassung),aktiv:z.boolean(),bisher:z.string().nullable()}).parse(eingabe)
    const {rows:[k]}=await db.query('SELECT teilnahme FROM mitte.konto WHERE id=$1 FOR UPDATE',[profil.id])
    const bisher=k.teilnahme?.meinungen??[]
    pruefe((bisher.at(-1)?.zeit??null)===f.bisher && (f.aktiv?!wirksam(bisher.at(-1)):bisher.at(-1)?.aktiv===true),409)
    const neu=eintrag(f.aktiv)
    const teilnahme={...k.teilnahme,meinungen:[...bisher,neu]}
    // Eine spätere Einwilligung erledigt die Prüfung früherer Inhalte nicht.
    if (!neu.aktiv) teilnahme.offen=neu.zeit
    await db.query('UPDATE mitte.konto SET teilnahme=$2 WHERE id=$1',[profil.id,teilnahme])
    await db.query('UPDATE mitte.stand SET version=version+1')
    return neu
  })
}
