import { zustimmungGueltig } from './zustimmung.mjs'
import { isDeepStrictEqual as gleich } from 'node:util'

// Wie bei Direktlinks zählt die erste Antwort als 1. Beiträge werden nur angehängt.
export function antwortbezugGueltig(beitrag,index) {
  const nr=beitrag.antwortAuf
  return nr===undefined || (Number.isSafeInteger(nr) && nr>0 && nr<=index)
}

// Autor und Zeitpunkt bleiben bei jeder Korrektur unverändert.
// Die Zustimmung wird unabhängig davon geprüft.
export function kommentarGueltig(alt,neu,ich) {
  if (gleich(alt,neu)) return true
  return alt.person===ich && typeof neu?.inhalt==='string' && !!neu.inhalt.trim() &&
    neu.inhalt.length<=100000 && neu.inhalt!==alt.inhalt &&
    gleich(neu,{...alt,inhalt:neu.inhalt,bearbeitet:true})
}

// Die lokale Vorschau speichert auch ältere Beispieldaten als vollständige Liste.
export function lokaleKommentareGueltig(alt,neu,ich) {
  if (neu.fragen?.some(f=>!f.beitraege.every(antwortbezugGueltig))) return false
  const fragen=new Map(alt?.fragen?.map(f=>[f.id,f]))
  if (neu.fragen?.some(f=>!diskussionGueltig(fragen.get(f.id),f,ich))) return false
  if (!alt) return true
  for (const bereich of ['fragen','aufgaben','feedback','dokumente']) {
    const diskussion=bereich==='fragen'
    const feld=diskussion?'beitraege':'kommentare'
    const aktuell=new Map(neu[bereich]?.map(e=>[e.id,e]))
    for (const bisher of alt[bereich]||[]) {
      const jetzt=aktuell.get(bisher.id)
      const ende=diskussion && bisher.verlauf.at(-1)
      const zu=ende?.abgeschlossen || ende?.ergebnis
      const vorher=bisher[feld]||[], nachher=jetzt?.[feld]||[]
      if (vorher.length>nachher.length || (zu && !gleich(vorher,nachher))) return false
      for (const [i,k] of vorher.entries()) {
        const n=nachher[i]
        if (!diskussion && !kommentarGueltig(k,n,ich)) return false
      }
      if (nachher.slice(vorher.length).some(k=>k?.person!==ich)) return false
    }
  }
  return true
}

// Derselbe Vertrag für lokale Vorschau und PostgreSQL. Die Nummer 0 bezeichnet
// den Ausgangsbeitrag. Zitate enthalten nur Koordinaten, niemals freien Fremdtext.
function diskussionGueltig(alt,f,ich) {
  if (f.vorstellung && !f.grund?.trim()) return false
  const ende=alt?.verlauf?.at(-1)
  const zu=!!(ende?.ergebnis || ende?.abgeschlossen)
  const quelle=[f,...f.beitraege]
  for (const [nr,k] of quelle.entries()) {
    const v=nr?alt?.beitraege[nr-1]:alt
    const wortlaut=x=>nr?{inhalt:x.inhalt}:{inhalt:x.grund,titel:x.titel}
    if (!Array.isArray(k.hilfreich??[]) || !zustimmungGueltig(k.hilfreich??[],v?.hilfreich??[],ich)) return false
    if (!v) {
      if (k.versionen || k.hilfreich?.length || k.bearbeitet) return false
      if (nr && k.auszug) {
        const {von,version,start,ende}=k.auszug
        if (![von,version,start,ende].every(Number.isSafeInteger) || von<0 || von>=nr ||
            version<0 || start<0 || ende<=start || (von||undefined)!==k.antwortAuf) return false
        const original=quelle[von], bisher=original.versionen??[]
        const s=version===bisher.length?(von?original.inhalt:original.grund):bisher[version]?.inhalt
        if (!s || ende>s.length || (k.auszug.ganz && (start!==0 || ende!==s.length))) return false
      }
      continue
    }
    if (v.person!==k.person || (!nr && (v.projekt!==k.projekt || v.vorstellung!==k.vorstellung))) return false
    const aenderung=!gleich(wortlaut(v),wortlaut(k))
    const gleichbleibend=zu || f.verlauf.length!==alt.verlauf.length
    if (gleichbleibend && (aenderung || !gleich(k.hilfreich,v.hilfreich))) return false
    if (aenderung) {
      if (v.person!==ich || k.person!==ich || (nr?!k.inhalt?.trim() || !k.bearbeitet:!k.titel?.trim())) return false
      const zuvor=wortlaut(v)
      // Die vorige Oberfläche kennt nur das Kennzeichen „bearbeitet“.
      if (nr && gleich(k.versionen,v.versionen)) k.versionen=[...(v.versionen??[]),zuvor]
      const ersetzt=k.versionen?.at(-1)?.ersetzt
      if (ersetzt!==undefined) {
        if (!Number.isSafeInteger(ersetzt) || ersetzt<=0 || ersetzt>8640000000000000) return false
        zuvor.ersetzt=ersetzt
      }
      if (!gleich(k.versionen,[...(v.versionen??[]),zuvor])) return false
    } else if (!gleich(k.versionen,v.versionen)) return false
    if (nr) {
      const fest=({inhalt,bearbeitet,versionen,hilfreich,zustimmung,...rest})=>rest
      if (!gleich(fest(k),fest(v))) return false
    }
    if (nr && !aenderung && k.bearbeitet!==v.bearbeitet) return false
  }
  return true
}
export { diskussionGueltig }
