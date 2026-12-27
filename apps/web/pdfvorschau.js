// Der Titel im Editor steht in einem Attribut. So beeinflusst die Länge
// des Namens die Cursorpositionen vor und hinter dem Block nicht.
const pdfvorschau=(()=>{
  function block(id,name) {
    return `<button type="button" class="pdfblock" data-pdf="${id}" data-name="${text(name)}" aria-label="PDF ansehen · ${text(name)}">
      ${icon('seite',24)}<span data-groesse="PDF"></span>${icon('vorschau',18)}</button>`.replace(/>\s+</g,'><')
  }
  function einrichten(taste,datei) {
    if (taste.dataset.bereit) return
    taste.dataset.bereit='ja'
    const quelle='/api/bilder/'+taste.dataset.pdf
    const zeile=taste.querySelector('span')
    const name=taste.dataset.name
    function groesse(bytes) {
      if (!bytes) return
      const mb=bytes>=1024*1024
      const wert=mb?bytes/1024/1024:Math.max(1,Math.round(bytes/1024))
      zeile.dataset.groesse='PDF · '+wert.toLocaleString('de-DE',{maximumFractionDigits:1})+(mb?' MB':' KB')
      taste.setAttribute('aria-label','PDF ansehen · '+name+' · '+zeile.dataset.groesse)
    }
    if (datei) groesse(datei.size)
    else fetch(quelle,{method:'HEAD'}).then(r=>{
      if (r.ok && r.headers.get('Content-Type')==='application/pdf') groesse(Number(r.headers.get('Content-Length')))
    }).catch(()=>{})
    taste.onclick=e=>{
      e.preventDefault()
      e.stopPropagation()
      anzeigen(name,datei,quelle)
    }
  }

  async function anzeigen(name,datei,quelle) {
    const dialog=document.createElement('dialog')
    dialog.className='medienvorschau pdfvorschau'
    dialog.setAttribute('aria-label','PDF-Vorschau · '+name)
    dialog.innerHTML=`<div><span>${text(name)}</span>
      <a hidden download aria-label="PDF herunterladen" title="PDF herunterladen">${icon('herunterladen',20)}</a>
      <button type="button" aria-label="Vorschau schließen" autofocus>${icon('schliessen',20)}</button></div>
      <section><canvas hidden></canvas><p role="status">PDF wird geladen …</p></section>
      <footer hidden><button type="button" aria-label="Vorherige Seite">${icon('rechts',18)}</button>
        <output></output><button type="button" aria-label="Nächste Seite">${icon('rechts',18)}</button></footer>`
    const [schliessen,zurueck,weiter]=dialog.querySelectorAll('button')
    const laden=dialog.querySelector('a'),flaeche=dialog.querySelector('canvas'),status=dialog.querySelector('p')
    const abbruch=new AbortController()
    let auftrag,seite=1,dokument,zeichnung
    schliessen.onclick=()=>dialog.close()
    dialog.onclick=e=>{if (e.target===dialog) dialog.close()}
    dialog.onclose=()=>{
      abbruch.abort()
      zeichnung?.cancel()
      auftrag?.destroy()
      if (laden.href) URL.revokeObjectURL(laden.href)
      dialog.remove()
    }
    document.body.append(dialog)
    dialog.showModal()

    function fehler() {
      status.hidden=false
      status.textContent='Dieses PDF lässt sich hier nicht anzeigen.'+(laden.hidden?'':' Du kannst es herunterladen.')
      flaeche.hidden=true
    }
    async function zeichnen(nummer) {
      if (zeichnung || !dokument || nummer<1 || nummer>dokument.numPages) return
      seite=nummer
      zurueck.disabled=nummer===1
      weiter.disabled=nummer===dokument.numPages
      dialog.querySelector('output').textContent=nummer+' von '+dokument.numPages
      dialog.querySelector('footer').hidden=dokument.numPages===1
      status.hidden=false
      flaeche.hidden=true
      status.textContent='Seite wird geladen …'
      try {
        const blatt=await dokument.getPage(nummer)
        if (!dialog.open || nummer!==seite) return
        const {width,height}=blatt.getViewport({scale:1})
        const viewport=blatt.getViewport({scale:Math.min(1600/width,2400/height)})
        flaeche.width=Math.ceil(viewport.width)
        flaeche.height=Math.ceil(viewport.height)
        flaeche.setAttribute('aria-label',name+' · Seite '+nummer)
        zeichnung=blatt.render({canvasContext:flaeche.getContext('2d'),viewport})
        await zeichnung.promise
        status.hidden=true
        flaeche.hidden=false
        flaeche.parentElement.scrollTop=0
        blatt.cleanup()
      } catch { if (dialog.open) fehler() }
      finally { if (nummer===seite) zeichnung=null }
    }
    zurueck.onclick=()=>zeichnen(seite-1)
    weiter.onclick=()=>zeichnen(seite+1)
    dialog.onkeydown=e=>{
      if (['ArrowLeft','ArrowRight'].includes(e.key)) {
        e.preventDefault()
        zeichnen(seite+(e.key==='ArrowRight'?1:-1))
      }
    }
    try {
      if (!datei) {
        const antwort=await fetch(quelle,{signal:abbruch.signal})
        if (!antwort.ok || antwort.headers.get('Content-Type')!=='application/pdf') throw new Error()
        datei=await antwort.blob()
      }
      if (!dialog.open) return
      laden.download=/\.pdf$/i.test(name)?name:name+'.pdf'
      laden.href=URL.createObjectURL(new Blob([datei],{type:'application/octet-stream'}))
      laden.hidden=false
      // Nur die Seiten zeichnen. Keine eingebetteten Aktionen, Formulare oder
      // externen Verweise aktivieren. Der Browser bekommt die Datei als Bytes.
      const [pdf,daten]=await Promise.all([import('/os/pdf.js'),datei.arrayBuffer()])
      if (!dialog.open) return
      pdf.GlobalWorkerOptions.workerSrc='/os/pdf.worker.js'
      auftrag=pdf.getDocument({data:new Uint8Array(daten),enableXfa:false,useWasm:false,
        maxImageSize:25000000,canvasMaxAreaInBytes:32000000})
      dokument=await auftrag.promise
      if (dialog.open) await zeichnen(1)
    } catch { if (dialog.open) fehler() }
  }
  return {block,einrichten}
})()
