import { isDeepStrictEqual as gleich } from 'node:util'

// Jede Person setzt oder entfernt nur ihre eigene Zustimmung.
export function zustimmungGueltig(neu,alt,ich) {
  const fremde=liste=>liste.filter(n=>n!==ich)
  return gleich(fremde(neu),fremde(alt)) && new Set(neu).size===neu.length
}

// Der lokale Dienst erhält immer alle Diskussionen auf einmal.
export function zustimmungenGueltig(fragen,bisher,ich) {
  const vorher=new Map(bisher?.map(f=>[f.id,f]))
  return fragen.every(f=>{
    const alt=vorher.get(f.id), letzter=alt?.verlauf.at(-1)
    // Wieder öffnen und zustimmen kann in derselben Speicherung ankommen.
    const fertig=(letzter?.ergebnis || letzter?.abgeschlossen) && f.verlauf.length===alt.verlauf.length
    // Ältere Oberflächen kennen die Zustimmung zum Ausgangsbeitrag noch nicht.
    if (alt?.zustimmung) f.zustimmung??=alt.zustimmung
    return [f,...f.beitraege].every((e,i)=>{
      const neu=e?.zustimmung??[], stand=(i?alt?.beitraege[i-1]:alt)?.zustimmung??[]
      return fertig?gleich(neu,stand):zustimmungGueltig(neu,stand,ich)
    })
  })
}
