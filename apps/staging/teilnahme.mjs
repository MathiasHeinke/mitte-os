import {sitzungPruefen,transaktion} from './daten.mjs'
import {pruefe} from './regeln.mjs'
import {z} from 'zod'

// Bei geändertem Wortlaut eine neue Fassung verwenden und die vorige im Versionsverlauf erhalten.
export const fassung='2026-12-29'
export const wortlaut='Ich willige ausdrücklich ein, dass MITTE meine eigenen politischen Meinungen, die ich in Beiträgen und Abstimmungen angebe, für die interne Diskussion und Abstimmung speichert und im jeweiligen Teilnehmerkreis zeigt. Das umfasst keine Weitergabe an externe KI-Anbieter.'
export function teilnahmeFelder() {
  return `<label class="teilnahme-wahl"><input type="checkbox" name="regeln" value="${fassung}" required>
    <span>Ich akzeptiere die <a target="_blank" rel="noopener" href="/teilnahme/">Teilnahmeregeln</a>. Die <a href="/datenschutz/" target="_blank" rel="noopener">Datenschutzhinweise</a> habe ich gelesen.</span></label>
    <label class="teilnahme-wahl"><input type="checkbox" name="meinungen" value="${fassung}">
    <span>Freiwillig · ${wortlaut} Du kannst das Konto auch ohne Einwilligung nutzen. Bitte teile dann keine politischen Meinungen. Widerruf unter Sicherheit oder per E-Mail.</span></label>`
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
      const w=z.strictObject({aktion:z.literal('widerruf-geprueft'),konto:z.int().positive(),zeit:z.iso.datetime()}).parse(eingabe)
      const r=await db.query(`UPDATE mitte.konto SET teilnahme=teilnahme-'offen' WHERE id=$1 AND teilnahme->>'offen'=$2`,[w.konto,w.zeit])
      pruefe(r.rowCount,409)
      await db.query('UPDATE mitte.stand SET version=version+1')
      return {erledigt:true}
    }
    const f=z.strictObject({fassung:z.literal(fassung),aktiv:z.boolean(),bisher:z.string().nullable()}).parse(eingabe)
    const {rows:[k]}=await db.query('SELECT teilnahme FROM mitte.konto WHERE id=$1 FOR UPDATE',[profil.id])
    const bisher=k.teilnahme?.meinungen??[]
    pruefe((bisher.at(-1)?.zeit??null)===f.bisher && !!bisher.at(-1)?.aktiv!==f.aktiv,409)
    const neu=eintrag(f.aktiv)
    const teilnahme={...k.teilnahme,meinungen:[...bisher,neu]}
    // Eine spätere Einwilligung erledigt die Prüfung früherer Inhalte nicht.
    if (!neu.aktiv) teilnahme.offen=neu.zeit
    await db.query('UPDATE mitte.konto SET teilnahme=$2 WHERE id=$1',[profil.id,teilnahme])
    await db.query('UPDATE mitte.stand SET version=version+1')
    return neu
  })
}
