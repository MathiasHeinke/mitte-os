import { isDeepStrictEqual as gleich } from 'node:util'
import { mitStimmenVon } from './zustimmung.mjs'

// Wie bei Direktlinks zählt die erste Antwort als 1. Beiträge werden nur angehängt.
export function antwortbezugGueltig(beitrag,index) {
  const nr=beitrag.antwortAuf
  return nr===undefined || (Number.isSafeInteger(nr) && nr>0 && nr<=index)
}

// Autor und Zeitpunkt bleiben bei jeder Korrektur unverändert.
// Die Stimmen werden unabhängig davon geprüft.
export function kommentarGueltig(alt,neu,ich) {
  if (gleich(alt,neu)) return true
  return alt.person===ich && typeof neu?.inhalt==='string' && !!neu.inhalt.trim() &&
    neu.inhalt.length<=100000 && neu.inhalt!==alt.inhalt &&
    gleich(neu,{...alt,inhalt:neu.inhalt,bearbeitet:true})
}

// Die lokale Vorschau speichert auch ältere Beispieldaten als vollständige Liste.
export function lokaleKommentareGueltig(alt,neu,ich) {
  if (neu.fragen?.some(f=>!f.beitraege.every(antwortbezugGueltig))) return false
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
        if (!kommentarGueltig(k,diskussion?mitStimmenVon(n,k):n,ich)) return false
      }
      if (nachher.slice(vorher.length).some(k=>k?.person!==ich)) return false
    }
  }
  return true
}
