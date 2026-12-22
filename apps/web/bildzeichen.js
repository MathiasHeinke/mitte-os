// Die Motive aus Hugeicons liegen zusammen in einer lokalen SVG-Datei.
function icon(id, mass = 22) {
  return `<svg class="motiv-${id}" aria-hidden="true" width="${mass}" height="${mass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><use href="/os/bildzeichen/hugeicons.svg#${id}"/></svg>`
}

const projektmotive = new Map([
  ['agenten', 'vergleich'], ['werkstatt', 'maske'],
  ['zugang', 'zugang'], ['finanzen', 'finanzen']
])
const teammotive = new Map([
  ['produkt', 'produkt'], ['technik', 'code'], ['forschung', 'forschung']
])

const zeichen = (projekt, mass = 20) => icon(projektmotive.get(projekt?.id) || 'projekte', mass)
const teambild = (team, mass = 20) => icon(teammotive.get(team?.id) || 'teams', mass)
