// Der markierte Wortlaut bleibt als Markdown im Beitrag. Der Link zeigt auf
// die aktuelle Fassung der Quelle, auch wenn sie später korrigiert wird.
const zitieren=(()=>{
  let auswahl,taste
  function schliessen() {
    taste?.remove()
    taste=auswahl=null
  }
  function uebernehmen() {
    const feld=document.querySelector('#beitrag textarea')
    if (!feld || !auswahl || auswahl.id!==id || istAbgeschlossen(frage)) return schliessen()
    const {nummer,person,wortlaut}=auswahl
    const quelle='/os/frage/'+id+(nummer?'?kommentar='+nummer:'')
    const name=person.replace(/[\[\]\\]/g,'\\$&')
    // Keine Formatierung, Links oder neuen Medien aus dem kopierten Wortlaut erzeugen.
    const zitat=wortlaut.replace(/[\\*`_~\[\]<>#|]/g,'\\$&').replace(/\n/g,'\n> ')
    const block='> ['+name+']('+quelle+')\n> '+zitat+'\n\n'
    schliessen()
    if (feld.hidden) document.querySelector('#beitrag [data-format=vorschau]').click()
    if (block.length+feld.value.length>100000) return hinweis('Bitte wähle eine kürzere Textstelle.')
    const position=feld.selectionEnd
    feld.setRangeText(block,0,0,'start')
    feld.setSelectionRange(position+block.length,position+block.length)
    feld.dispatchEvent(new Event('input',{bubbles:true}))
    feld.editor.fokus()
    feld.closest('form').scrollIntoView({block:'nearest'})
  }
  function anbieten() {
    if (taste && document.activeElement===taste) return
    const s=getSelection()
    if (seite!=='frage' || !frage || !document.querySelector('#beitrag') || s.isCollapsed || !s.rangeCount) return schliessen()
    const bereich=s.getRangeAt(0)
    const knoten=bereich.commonAncestorContainer
    const abschnitt=(knoten.nodeType===1?knoten:knoten.parentElement)?.closest('#seite>.lesefassung,.beitragszeile>.wortlaut>.lesefassung')
    if (!abschnitt || abschnitt.closest('form')) return schliessen()
    const wortlaut=s.toString().trim()
    if (!wortlaut) return schliessen()
    const zeile=abschnitt.closest('.beitragszeile')
    const nummer=zeile?Number(zeile.dataset.leseziel.slice(8))+1:0
    const person=nummer?frage.beitraege[nummer-1]?.person:frage.person
    if (!person) return schliessen()
    auswahl={id,nummer,person,wortlaut}
    if (!taste) {
      taste=document.createElement('button')
      taste.type='button'
      taste.className='primaer zitieren'
      taste.textContent='Zitieren'
      taste.setAttribute('aria-keyshortcuts','Alt+Q')
      taste.onpointerdown=e=>e.preventDefault()
      taste.onclick=uebernehmen
      document.body.append(taste)
    }
    const ort=bereich.getBoundingClientRect()
    taste.style.left=Math.max(8,Math.min(innerWidth-taste.offsetWidth-8,ort.left+(ort.width-taste.offsetWidth)/2))+'px'
    taste.style.top=Math.max(8,Math.min(innerHeight-taste.offsetHeight-8,ort.top>56?ort.top-taste.offsetHeight-8:ort.bottom+8))+'px'
  }
  document.addEventListener('selectionchange',anbieten)
  document.addEventListener('keydown',e=>{
    if (!taste || e.isComposing) return
    if (e.key==='Escape') schliessen()
    else if (e.key==='Tab' && document.activeElement!==taste) {
      e.preventDefault()
      taste.focus({preventScroll:true})
    } else if (e.altKey && e.code==='KeyQ') {
      e.preventDefault()
      uebernehmen()
    }
  })
  document.addEventListener('scroll',schliessen,true)
  window.addEventListener('resize',schliessen)
  return {schliessen}
})()
