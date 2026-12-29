// Browser und Dienst prüfen dieselben Änderungen. Der Text selbst wird nicht politisch eingestuft.
function meinungswahlNoetig(bereich,neu,alt,name) {
  const stimme=(a,b)=>['zustimmung','ablehnung'].some(f=>a[f]?.includes(name) && !b?.[f]?.includes(name))
  const umfrage=(a,b)=>a.umfrage && !b?.umfrage
  if (umfrage(neu,alt)) return true
  if (bereich==='aufgaben') return neu.kommentare.some((k,i)=>!k.geloescht && umfrage(k,alt?.kommentare[i]))
  if (bereich!=='fragen') return false
  if (!alt || neu.titel!==alt.titel || neu.grund!==alt.grund || stimme(neu,alt)) return true
  if (neu.verlauf.slice(alt.verlauf.length).some(s=>s.grund || s.ergebnis)) return true
  return neu.beitraege.some((b,i)=>{
    const vorher=alt.beitraege[i]
    return !b.geloescht && (!vorher || b.inhalt!==vorher.inhalt || umfrage(b,vorher) || stimme(b,vorher))
  })
}
// Vor dem externen Dateiscan steht noch keine geprüfte Vorversion zur Verfügung.
function anhangMitWahl({bereich,wert}) {
  return bereich==='fragen' || !!wert.umfrage ||
    (bereich==='aufgaben' && Array.isArray(wert.kommentare) && wert.kommentare.some(k=>k?.umfrage))
}
if (typeof module!=='undefined') module.exports={meinungswahlNoetig,anhangMitWahl}
