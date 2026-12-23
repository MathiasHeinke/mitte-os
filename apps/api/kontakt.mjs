// Freiwillige Kontaktangaben im Profil. Beide Dienste prüfen und speichern sie nach denselben Regeln.
const netzwerke={
  instagram:{titel:'Instagram',host:/^(?:www\.|m\.)?instagram\.com$/,name:/^(?!\.+$)[a-z0-9._]{1,30}$/i,basis:'https://www.instagram.com/'},
  x:{titel:'X',host:/^(?:www\.|mobile\.)?(?:x|twitter)\.com$/,name:/^[a-z0-9_]{1,15}$/i,basis:'https://x.com/'},
  linkedin:{titel:'LinkedIn',host:/^(?:[a-z]{2,3}\.)?linkedin\.com$/,name:/^[\p{L}\p{N}_-]{1,100}$/u,
    basis:'https://www.linkedin.com/',bereiche:['in','company','school']},
  crunchbase:{titel:'Crunchbase',host:/^(?:www\.)?crunchbase\.com$/,name:/^[\p{L}\p{N}_-]{1,100}$/u,
    basis:'https://www.crunchbase.com/',bereiche:['person','organization']},
  github:{titel:'GitHub',host:/^(?:www\.)?github\.com$/,name:/^[a-z0-9][a-z0-9-]{0,38}$/i,basis:'https://github.com/'}
}
export const kontaktfelder=[...Object.keys(netzwerke),'telefon','kontaktmail','webseite1','webseite2']

// Ohne Schema gilt https. Andere Schemata wie „javascript:“ und Adressen mit Zugangsdaten sind ausgeschlossen.
function adresse(eingabe) {
  const ziel=URL.parse(/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(eingabe)?eingabe:'https://'+eingabe)
  return ziel && ['http:','https:'].includes(ziel.protocol) && !ziel.username && !ziel.password &&
    /^[^.]+(?:\.[^.]+)*\.[a-z][a-z0-9-]+$/.test(ziel.hostname) ? ziel : null
}

// Ein Name wie „@kim“ wird zur vollständigen Adresse. Gespeichert wird immer dieselbe Schreibweise ohne Suchteil.
function netzwerkadresse({host,name,basis,bereiche},eingabe) {
  let teile
  if (eingabe.includes('/')) {
    const ziel=adresse(eingabe)
    if (!ziel || ziel.port || !host.test(ziel.hostname)) return null
    try { teile=ziel.pathname.split('/').filter(Boolean).map(decodeURIComponent) } catch { return null }
  } else {
    if (host.test(eingabe.toLowerCase())) return null
    teile=[...(bereiche?[bereiche[0]]:[]),eingabe]
  }
  const bereich=bereiche?teile.shift():''
  const kennung=teile[0]?.replace(/^@/,'')
  // Beiträge und andere Unterseiten sind kein Profil.
  if ((bereiche && !bereiche.includes(bereich)) || teile.length!==1 || !name.test(kennung)) return null
  return basis+(bereich && bereich+'/')+encodeURIComponent(kennung)
}

function kontaktPruefen(feld,eingabe) {
  const wert=eingabe.trim()
  if (!wert) return {wert}
  if (Object.hasOwn(netzwerke,feld)) {
    const netzwerk=netzwerke[feld]
    // Ein einzelner Buchstabe kann in der gespeicherten Webadresse bis zu zwölf Zeichen belegen.
    // Der dekodierte Profilname unterliegt weiterhin der jeweiligen Grenze des Netzwerks.
    const ziel=wert.length<=2048 && netzwerkadresse(netzwerk,wert)
    return ziel?{wert:ziel}:{fehler:`Gib bei ${netzwerk.titel} deinen Profilnamen oder den Link zu deinem Profil auf ${new URL(netzwerk.basis).hostname.replace('www.','')} an.`}
  }
  if (feld==='telefon') {
    const ziffern=wert.replace(/\D/g,'').length
    return wert.length<=30 && /^\+?[\d ()/.-]+$/.test(wert) && ziffern>=5 && ziffern<=15
      ?{wert}:{fehler:'Gib eine Telefonnummer mit 5 bis 15 Ziffern an, zum Beispiel +49 30 1234567.'}
  }
  if (feld==='kontaktmail') return wert.length<=254 && /^[^\s@<>"(),:;\\[\]]+@[^\s@<>"(),:;\\[\]/?#%&]+\.[^\s@<>"(),:;\\[\]/?#%&.]+$/.test(wert)
    ?{wert}:{fehler:'Gib eine gültige E-Mail-Adresse für den Kontakt an.'}
  const ziel=wert.length<=200 && adresse(wert)
  return ziel && ziel.href.length<=200?{wert:ziel.href}:{fehler:'Gib für jede Website einen Link mit http:// oder https:// und höchstens 200 Zeichen an.'}
}

// Jedes geänderte Feld kommt mit seinem bisherigen Wert. Fehlende Felder bleiben unverändert, leere werden entfernt.
export function kontaktAenderung(felder) {
  const neu={}
  const bisher={}
  for (const feld of kontaktfelder) {
    if (felder[feld]===undefined) continue
    const alt=felder['bisher-'+feld]
    if (typeof felder[feld]!=='string' || typeof alt!=='string') return {fehler:'Bitte lade das Profil neu.'}
    const {wert,fehler}=kontaktPruefen(feld,felder[feld])
    if (fehler) return {fehler}
    neu[feld]=wert
    bisher[feld]=alt
  }
  return Object.keys(neu).length?{neu,bisher}:{}
}

export const kontaktPasst=(kontakt,{neu,bisher})=>Object.keys(neu).every(feld=>bisher[feld]===(kontakt?.[feld]||''))

export const kontaktErgaenzen=(kontakt,neu)=>Object.fromEntries(
  Object.entries({...kontakt,...neu}).filter(([,wert])=>wert))
