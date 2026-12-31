// Die Motive aus Hugeicons liegen zusammen in einer lokalen SVG-Datei.
function icon(id, mass = 22, projekt=false) {
  return `<svg ${projekt?`data-projektsymbol="${id}" `:''}class="motiv-${id}" aria-hidden="true" width="${mass}" height="${mass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><use href="/os/bildzeichen/hugeicons.svg#${id}"/></svg>`
}

const projektmotive = new Map([
  ['agenten', 'vergleich'], ['werkstatt', 'maske'],
  ['zugang', 'zugang'], ['finanzen', 'finanzen']
])
const teammotive = new Map([
  ['produkt', 'produkt'], ['technik', 'code'], ['forschung', 'forschung']
])

const projektsymbole = new Map([
  ['projekte','Ordner'], ['maske','Oberfläche'], ['code','Entwicklung'], ['produkt','Idee'],
  ['forschung','Forschung'], ['vergleich','Diagramm'], ['daten','Datenbank'], ['wolke','Cloud'],
  ['buch','Wissen'], ['diskussion','Diskussion'], ['teams','Gemeinschaft'], ['zugang','Sicherheit'],
  ['finanzen','Finanzen'], ['ort','Ort'], ['post','Post'], ['einstellungen','Einstellungen']
])
function projektmotiv(p) {
  return projektsymbole.has(p?.symbol)?p.symbol:projektmotive.get(p?.id)||'projekte'
}
const zeichen = (projekt, mass = 20) => icon(projektmotiv(projekt), mass, true)
const teambild = (team, mass = 20) => icon(teammotive.get(team?.id) || 'teams', mass)
