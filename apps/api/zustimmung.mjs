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
export function stimmenErgaenzen(neu,alt,ich) {
  if (!neu || !alt) return
  if (alt.zustimmung) neu.zustimmung??=alt.zustimmung
  // Ein Like aus einer älteren Oberfläche ersetzt nur die eigene Gegenstimme.
  if (alt.ablehnung && neu.ablehnung===undefined) {
    neu.ablehnung=neu.zustimmung?.includes(ich)?alt.ablehnung.filter(n=>n!==ich):alt.ablehnung
  }
  // Nach dem Zurücknehmen speichert der Server keine leere Liste.
  if (!alt.ablehnung && neu.ablehnung?.length===0) delete neu.ablehnung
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
      // Mit einem Kommentar entfallen seine Stimmen. Die Löschung selbst prüfen die Kommentarregeln.
      if (i && e?.geloescht) return true
      stimmenErgaenzen(e,stand,ich)
      if (!fertig) return stimmenGueltig(e,stand,ich)
      return stimmfelder.every(feld=>gleich(e?.[feld]??[],stand?.[feld]??[]))
    })
  })
}
