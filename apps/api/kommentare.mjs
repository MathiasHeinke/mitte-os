import { isDeepStrictEqual as gleich } from 'node:util'
import { mitStimmenVon } from './zustimmung.mjs'
import loeschungen from '../web/geloescht.js'

// Wie bei Direktlinks zählt die erste Antwort als 1. Beiträge werden nur angehängt.
export function antwortbezugGueltig(beitrag,index) {
  const nr=beitrag.antwortAuf
  return nr===undefined || (Number.isSafeInteger(nr) && nr>0 && nr<=index)
}

// Autor und Zeitpunkt bleiben bei jeder Korrektur unverändert.
// Die Stimmen werden unabhängig davon geprüft.
export function kommentarGueltig(alt,neu,ich) {
  if (gleich(alt,neu)) return true
  return !alt.geloescht && alt.person===ich && neu?.inhalt!==loeschungen.wortlaut && typeof neu?.inhalt==='string' && !!neu.inhalt.trim() &&
    neu.inhalt.length<=100000 && neu.inhalt!==alt.inhalt &&
    gleich(neu,{...alt,inhalt:neu.inhalt,bearbeitet:true})
}

// Eigene Kommentare löscht jedes Mitglied selbst, alle anderen nur die Verwaltung.
// KI-Apps mit Webfreigabe dürfen nichts löschen. Vom Kommentar bleibt nur die Position.
export function loeschungGueltig(alt,neu,profil) {
  return !alt.geloescht && neu?.geloescht===true && !profil.freigabe &&
    (profil.verwaltung===true || alt.person===profil.name) && gleich(neu,loeschungen.leeren(alt))
}

// Die Korrektur lässt Stimmen, Antworten und frühere Entscheidungen unangetastet.
export function startbeitragGueltig(alt,neu,ich) {
  if (!alt) return neu.bearbeitet===undefined
  if (neu.person!==alt.person || neu.projekt!==alt.projekt || neu.vorstellung!==alt.vorstellung) return false
  if (neu.titel===alt.titel && neu.grund===alt.grund) return neu.bearbeitet===alt.bearbeitet
  if (alt.umfrage || alt.beitraege.some(b=>b.umfrage)) return false
  const ende=alt.verlauf.at(-1)
  return alt.person===ich && !ende?.abgeschlossen && !ende?.ergebnis &&
    typeof neu.titel==='string' && !!neu.titel.trim() && neu.titel.length<=160 &&
    typeof neu.grund==='string' && neu.grund.length<=100000 && (!alt.vorstellung || !!neu.grund.trim()) &&
    gleich(neu,{...alt,titel:neu.titel,grund:neu.grund,bearbeitet:true})
}

// Die lokale Vorschau speichert auch ältere Beispieldaten als vollständige Liste.
export function lokaleKommentareGueltig(alt,neu,ich,verwaltung=false) {
  if (neu.fragen?.some(f=>!f.beitraege.every(antwortbezugGueltig))) return false
  if (!alt) return true
  const vorherigeFragen=new Map(alt.fragen?.map(f=>[f.id,f]))
  for (const f of neu.fragen||[]) {
    if (!startbeitragGueltig(vorherigeFragen.get(f.id),f,ich)) return false
  }
  for (const bereich of ['fragen','aufgaben','feedback','dokumente']) {
    const diskussion=bereich==='fragen'
    const feld=diskussion?'beitraege':'kommentare'
    const aktuell=new Map(neu[bereich]?.map(e=>[e.id,e]))
    for (const bisher of alt[bereich]||[]) {
      const jetzt=aktuell.get(bisher.id)
      const ende=diskussion && bisher.verlauf.at(-1)
      const zu=ende?.abgeschlossen || ende?.ergebnis
      const vorher=bisher[feld]||[], nachher=jetzt?.[feld]||[]
      if (vorher.length>nachher.length || (zu && vorher.length!==nachher.length)) return false
      for (const [i,k] of vorher.entries()) {
        const n=nachher[i]
        if (gleich(k,n)) continue
        if (n?.geloescht) {
          if ((zu && !verwaltung) || !loeschungGueltig(k,n,{name:ich,verwaltung})) return false
          continue
        }
        if (zu) return false
        if (!kommentarGueltig(k,diskussion?mitStimmenVon(n,k):n,ich)) return false
      }
      if (nachher.slice(vorher.length).some(k=>k?.person!==ich || k.geloescht)) return false
    }
  }
  return true
}
