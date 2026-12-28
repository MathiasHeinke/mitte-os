// Ein gelöschter Kommentar behält seine Position, damit Direktlinks, Antworten
// und Lesestände der übrigen Kommentare stimmen. Der feste Text ist zugleich das
// gespeicherte Merkmal. Frühere Fassungen zeigen ihn an und können ihn nicht verlieren.
const loeschungen = (() => {
  const wortlaut = 'Dieser Kommentar wurde gelöscht.'
  // Text, Anhänge, Umfrage, Stimmen und Antwortbezug entfallen.
  const leeren = k => ({person:k.person,zeit:k.zeit,inhalt:wortlaut,geloescht:true,
    ...(k.zustimmung || k.anzahl!==undefined) && {anzahl:0,zustimmung:[]}})
  const vorhandene = liste => (liste||[]).filter(k=>!k.geloescht)
  return {wortlaut,leeren,vorhandene}
})()

if (typeof module !== 'undefined') module.exports = loeschungen
