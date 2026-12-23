import { isDeepStrictEqual as gleich } from 'node:util'

// Stimmen dafür und dagegen stehen als Namen in getrennten Listen.
export const stimmfelder=['zustimmung','ablehnung']

// Jede Person setzt oder entfernt nur ihre eigene Zustimmung.
export function zustimmungGueltig(neu,alt,ich) {
  const fremde=liste=>liste.filter(n=>n!==ich)
  return gleich(fremde(neu),fremde(alt)) && new Set(neu).size===neu.length
}

// Dieselbe Regel gilt für beide Richtungen. Niemand stimmt zugleich dafür und dagegen.
export function stimmenGueltig(neu,alt,ich) {
  return stimmfelder.every(feld=>zustimmungGueltig(neu?.[feld]??[],alt?.[feld]??[],ich)) &&
    !stimmfelder.every(feld=>neu?.[feld]?.includes(ich))
}

// Ältere Oberflächen kennen die Stimmen dagegen und die Zustimmung zum Ausgangsbeitrag noch nicht.
export function stimmenErgaenzen(neu,alt) {
  for (const feld of stimmfelder) if (neu && alt?.[feld]) neu[feld]??=alt[feld]
}

// Für den Vergleich des Wortlauts zählt der gespeicherte Stand der Stimmen.
export function mitStimmenVon(neu,alt) {
  const {ablehnung,...rest}={...neu,zustimmung:alt.zustimmung}
  return alt.ablehnung?{...rest,ablehnung:alt.ablehnung}:rest
}

// Der lokale Dienst erhält immer alle Diskussionen auf einmal.
export function zustimmungenGueltig(fragen,bisher,ich) {
  const vorher=new Map(bisher?.map(f=>[f.id,f]))
  return fragen.every(f=>{
    const alt=vorher.get(f.id), letzter=alt?.verlauf.at(-1)
    // Wieder öffnen und zustimmen kann in derselben Speicherung ankommen.
    const fertig=(letzter?.ergebnis || letzter?.abgeschlossen) && f.verlauf.length===alt.verlauf.length
    return [f,...f.beitraege].every((e,i)=>{
      const stand=i?alt?.beitraege[i-1]:alt
      stimmenErgaenzen(e,stand)
      if (!fertig) return stimmenGueltig(e,stand,ich)
      return stimmfelder.every(feld=>gleich(e?.[feld]??[],stand?.[feld]??[]))
    })
  })
}
