// Nur echte Eingaben oder das Öffnen des Fensters zählen als Aktivität.
// Ein sichtbarer, aber unbenutzter Tab ruft nur die Liste ab.
const anwesenheit=(()=>{
  let kontakte=[],zuletzt=0,aktiv=true,konto,anfrage,fenster
  function zeigen() {
    const taste=document.querySelector('#anwesend')
    if (!taste) return
    const sichtbar=new Set(kontakte)
    const leute=daten.konten.filter(p=>p.status==='aktiv' && sichtbar.has(p.konto))
      .sort((a,b)=>a.name.localeCompare(b.name,'de'))
    taste.hidden=!leute.length
    const titel=leute.length+' online'
    taste.setAttribute('aria-label',titel+' · Mitglieder anzeigen')
    taste.title=titel
    taste.innerHTML=leute.slice(0,4).map(p=>mitgliedsbild(p.name,p.foto)).join('')+
      (leute.length>4?'<span class="weitere">+'+(leute.length-4)+'</span>':'')+'<span class="onlinetext">Online</span>'
    taste.onclick=()=>{
      fenster=document.createElement('dialog')
      fenster.className='onlinefenster'
      fenster.setAttribute('aria-labelledby','onlinetitel')
      fenster.innerHTML=`<div class="verteilt"><h2 id="onlinetitel">Gerade online</h2>
        <button class="symbol" type="button" aria-label="Schließen" autofocus>${icon('schliessen',18)}</button></div>
        <p class="leise">Hier erscheinen Mitglieder, die in den letzten fünf Minuten aktiv waren.</p><ul></ul>`
      const dialog=fenster
      dialog.querySelector('button').onclick=()=>dialog.close()
      dialog.onclick=e=>{
        if (e.target.closest('a')) dialog.close()
        if (e.target===dialog && !dialog.matches(':hover')) dialog.close()
      }
      dialog.onclose=()=>{dialog.remove();if (fenster===dialog) fenster=null}
      document.body.append(dialog)
      dialog.showModal()
      liste()
    }
    function liste() {
      const ul=fenster.querySelector('ul')
      const html=leute.map(p=>`<li><a href="/os/mitglieder/${p.konto}">${mitgliedsbild(p.name,p.foto)}${text(p.name)}</a>
        ${p.konto===konto?'<small>Du</small>':`<a href="/os/${text(gemeinsam.direkt(p.name))}" class="symbol" aria-label="Nachricht an ${text(p.name)}" title="Nachricht schreiben">${icon('post',18)}</a>`}</li>`).join('')
      if (ul.vorlage!==html) {
        const fokus=ul.contains(document.activeElement)?document.activeElement.getAttribute('href'):null
        ul.innerHTML=ul.vorlage=html
        if (fokus) Array.from(ul.querySelectorAll('a')).find(a=>a.getAttribute('href')===fokus)?.focus({preventScroll:true})
      }
    }
    if (fenster?.open) liste()
  }
  async function abrufen() {
    if (!konto || document.hidden || anfrage || (!aktiv && seite!=='start')) return
    const nr=konto,melden=aktiv
    aktiv=false
    zuletzt=Date.now()
    anfrage=true
    try {
      const antwort=await fetch('/api/anwesenheit',{method:melden?'PUT':'GET',headers:{'X-Mitte-Profil':String(nr)}})
      if (!antwort.ok) throw new Error()
      const liste=await antwort.json()
      if (profil().id!==nr) return
      kontakte=liste
    } catch { kontakte=[] }
    finally { anfrage=false }
    zeigen()
  }
  function aktualisieren() {
    if (konto!==profil().id) {
      konto=profil().id
      kontakte=[]
      aktiv=true
      zuletzt=0
    }
    if (seite==='start') {
      const taste=document.createElement('button')
      taste.type='button'
      taste.id='anwesend'
      taste.hidden=true
      taste.setAttribute('aria-haspopup','dialog')
      document.querySelector('header .oben').prepend(taste)
      zeigen()
    } else fenster?.close()
    if (Date.now()-zuletzt>10000) void abrufen()
  }
  function melden() {
    if (document.hidden) return
    aktiv=true
    if (Date.now()-zuletzt>20000) void abrufen()
  }
  for (const art of ['keydown','pointerdown','wheel','touchmove']) {
    document.addEventListener(art,melden,{passive:true,capture:true})
  }
  document.addEventListener('visibilitychange',melden)
  setInterval(abrufen,20000)
  return {aktualisieren}
})()
