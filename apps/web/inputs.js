// Längere Eingaben bleiben beim Tippen und Einfügen vollständig erhalten.
let hinweisNummer=0
function laengePruefen(feld,inhalt=feld.value,grenze=Number(feld.dataset.grenze)) {
  const zuViel=inhalt.length-grenze
  const anker=feld.closest('.schreibfeld, .kennwort, .projekttitel')||feld
  const bisher=feld.getAttribute('aria-errormessage')
  let hinweis=bisher && document.getElementById(bisher)
  if (zuViel<=0) {
    if (hinweis) {
      hinweis.remove()
      feld.removeAttribute('aria-errormessage')
      feld.removeAttribute('aria-invalid')
      feld.setCustomValidity('')
    }
    return true
  }
  if (!hinweis) {
    hinweis=document.createElement('span')
    hinweis.className='laengenhinweis'
    hinweis.id='laenge-'+(++hinweisNummer)
    hinweis.setAttribute('role','alert')
    anker.after(hinweis)
    feld.setAttribute('aria-errormessage',hinweis.id)
    feld.setAttribute('aria-invalid','true')
  }
  const meldung=`${zuViel.toLocaleString('de-DE')} Zeichen zu viel. Bitte kürze die Eingabe auf ${grenze.toLocaleString('de-DE')} Zeichen.`
  hinweis.textContent=meldung
  feld.setCustomValidity(meldung)
  return false
}

function eingabenPruefen(bereich) {
  let erstes
  for (const feld of bereich.querySelectorAll('[data-grenze]')) {
    if (!laengePruefen(feld)) erstes??=feld
  }
  return erstes
}

for (const ereignis of ['input','change']) {
  document.addEventListener(ereignis,({target})=>{
    if (target.matches?.('[data-grenze]')) laengePruefen(target)
  },true)
}
document.addEventListener('submit',e=>{
  const feld=eingabenPruefen(e.target)
  if (!feld) return
  e.preventDefault()
  e.stopImmediatePropagation()
  feld.focus()
},true)
eingabenPruefen(document)
