// Die Auswahl bleibt ein Formularfeld. Der Browser übernimmt Tastatur, Fokus und Prüfung.
function auswahlmotiv(feld, wert) {
  switch (feld.name || feld.id) {
    case 'art': return icon(wert==='fehler'?'info':'plus',16)
    case 'status': return standSymbol({offen:1, arbeit:0, fertig:3}[wert])
    case 'phase': return standSymbol(Number(wert))
    case 'prioritaet': return `<span class="prioritaet ${wert}">${icon(wert==='hoch'?'dringend':wert,16)}</span>`
    case 'an':
    case 'person': return wert ? bild(wert) : icon('person',16)
    case 'team': return wert ? teambild(daten.teams.find(t=>t.id===wert),16) : icon('team',16)
    case 'filter':
    case 'projekt':
      if (wert==='allgemein' || (!wert && feld.closest('#fragen-editor'))) return icon('diskussion',16)
      if (!wert && feld.id==='filter') return icon('liste',16)
      return zeichen(findeProjekt(wert),16)
  }
  return ''
}

function auswahlGestalten() {
  if (!CSS.supports('appearance','base-select')) return
  for (const feld of alle('#seite select')) {
    for (const eintrag of feld.options) {
      const motiv = auswahlmotiv(feld,eintrag.value)
      eintrag.innerHTML = `<span class="auswahlmotiv" aria-hidden="true">${motiv}</span><span class="auswahltext">${text(eintrag.textContent)}</span>${icon('haken',16)}`
    }
    feld.insertAdjacentHTML('afterbegin',`<button type="button"><selectedcontent></selectedcontent>${icon('unten',14)}</button>`)
  }
}
