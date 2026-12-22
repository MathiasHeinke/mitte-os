// Gemeinsame Schreibfläche für Artikel, Aufgaben und Gespräche.
const beitraege = (() => {
  // https://www.npmjs.com/package/markdown-it/v/15.0.3, Lizenz in markdown-it/LICENSE.
  const markdown = markdownit({html:false, breaks:true, linkify:true})
  // Auch Domains ohne Protokoll erkennen. Ein ausdrücklich gesetztes http:// bleibt erhalten.
  const links = markdown.linkify
  links.set({fuzzyLink:true})
  links.tlds(['app','berlin','cloud','dev','digital','network','online','social','tech','tools','xyz'],true)
  const normalisieren = links.normalize.bind(links)
  links.normalize = treffer => {
    if (!treffer.schema) treffer.url='https://'+treffer.url
    else normalisieren(treffer)
  }
  const bildadresse = /^(?:bild|video):([a-f0-9]{16})$/
  const verweis = /!\[([^\]\n]*)\]\((?:bild|video):([a-f0-9]{16})\)/g
  const erlaubt = /^(https?:\/\/|mailto:|\/os\/|#)/i
  markdown.validateLink = url => erlaubt.test(url) || bildadresse.test(url)
  markdown.renderer.rules.image = (teile, i) => {
    const url = teile[i].attrGet('src')
    const titel = text(teile[i].content || 'Bild')
    const lokal = bildadresse.exec(url)
    // Externe Bilder erst laden, wenn jemand den Link ausdrücklich öffnet.
    if (!lokal) return `<a href="${text(url)}" rel="noreferrer">${titel}</a>`
    if (url.startsWith('video:')) return `<video controls playsinline preload="metadata" data-bild="${lokal[1]}" aria-label="${titel}"></video>`
    return `<img data-bild="${lokal[1]}" alt="${titel}" decoding="async" loading="lazy">`
  }
  // Verweise mit @ zeigen den aktuellen Namen oder Titel. Andere Links behalten ihren Text.
  markdown.core.ruler.push('verweise', ({tokens}) => {
    for (const {children} of tokens) children?.forEach((teil, i) => {
      const linktext = children[i+1]?.content
      if (teil.type!=='link_open' || !linktext?.startsWith('@')) return
      const ziel = verweise.anzeige(teil.attrGet('href'), linktext)
      if (!ziel) return
      const ende = children.findIndex((t, n) => n>i && t.type==='link_close')
      children[i+1].content = ziel.titel
      children.splice(i+2, ende-i-2)
      teil.attrSet('class', 'seitenverweis')
      teil.meta = ziel.symbol
    })
  })
  markdown.renderer.rules.link_open = (teile, i, optionen, umgebung, renderer) =>
    renderer.renderToken(teile, i, optionen)+(teile[i].meta ? icon(teile[i].meta, 16) : '')
  function lesen(inhalt='') {
    return `<div class="lesefassung">${markdown.render(inhalt)}</div>`
  }
  // In reinen Textfeldern nur die Webadressen verlinken und den übrigen Text unverändert anzeigen.
  function mitLinks(inhalt='') {
    let html='', anfang=0
    for (const treffer of links.match(inhalt) || []) {
      const ziel=markdown.normalizeLink(treffer.url)
      if (!/^https?:\/\//i.test(ziel) || !markdown.validateLink(ziel)) continue
      html+=text(inhalt.slice(anfang,treffer.index))
      html+=`<a class="textlink" href="${text(ziel)}" rel="noreferrer">${text(treffer.raw)}</a>`
      anfang=treffer.lastIndex
    }
    return html+text(inhalt.slice(anfang))
  }
  function kurz(inhalt='') {
    const abschnitte = markdown.parse(inhalt.replace(verweis, 'Bild'), {})
    return abschnitte.map(a => a.children
      ? a.children.map(t => t.type.endsWith('break') ? ' ' : t.content).join('')
      : a.content).filter(Boolean).join(' ').trim()
  }

  // Bilder aus Entwürfen bleiben bis zum Absenden im Arbeitsspeicher dieses Tabs.
  // Gespeicherte Fassungen verweisen auch in der Historie auf dieselbe Datei.
  const vorlaeufig = new Map()
  // Anhänge eines Tickets bleiben beim Schreiben getrennt vom Text. Auch eine reine Bildantwort ist möglich.
  const ticketDateien = new Map()
  function mitAnhaengen(inhalt) {
    if (seite!=='feedback') return inhalt
    const teile=[inhalt.trimEnd(),...(ticketDateien.get(id)?.values()||[])]
    return teile.filter(Boolean).join('\n\n')
  }
  function ticketLeeren(verwerfen=false) {
    if (verwerfen) for (const key of ticketDateien.get(id)?.keys()||[]) vorlaeufig.delete(key)
    ticketDateien.delete(id)
  }
  function bildpaket(inhalt) {
    return [...vorlaeufig].filter(([id])=>inhalt.includes('bild:'+id) || inhalt.includes('video:'+id)).map(([id,datei])=>
      new Promise((resolve,reject)=>{
        const leser=new FileReader()
        leser.onerror=()=>reject(leser.error)
        leser.onload=()=>resolve({id,format:datei.type,inhalt:leser.result.split(',')[1]})
        leser.readAsDataURL(datei)
      }))
  }
  function bestaetigen(bilder) {
    for (const {id} of bilder) vorlaeufig.delete(id)
  }
  const adressen = new Map()
  function bilderAnzeigen() {
    const bilder = alle('[data-bild]')
    const sichtbar = new Set(bilder.map(b => b.dataset.bild))
    for (const [id,adresse] of adressen) {
      if (!sichtbar.has(id)) {
        URL.revokeObjectURL(adresse)
        adressen.delete(id)
      }
    }
    bilder.forEach(bild => {
      if (bild.hasAttribute('src')) return
      const id=bild.dataset.bild
      const datei=vorlaeufig.get(id)
      if (datei && !adressen.has(id)) adressen.set(id,URL.createObjectURL(datei))
      bild.onerror=()=>{
        if (bild.tagName!=='VIDEO') return bild.replaceWith(document.createTextNode(bild.alt+' (Bild nicht verfügbar)'))
        if (!bild.controls) return bild.replaceWith(document.createTextNode('Video'))
        const link=document.createElement('a')
        link.href=bild.src
        link.download='Video'
        link.textContent='Video herunterladen'
        bild.replaceWith(link)
      }
      bild.src=adressen.get(id) || '/api/bilder/'+id
    })
  }
  const werkzeuge = {
    bild:'Bild hinzufügen', fett:'Fett', kursiv:'Kursiv',
    link:'Link einfügen', liste:'Aufzählung', vorschau:'Markdown-Vorschau'
  }
  function feld(eingabe,senden='') {
    const ticket=seite==='feedback'
    const titelBild=ticket?'Bild oder Video hinzufügen':werkzeuge.bild
    const dateien = `<input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif${ticket?',video/mp4,video/webm,video/quicktime':''}" aria-label="${ticket?'Bilder und Videos':'Bilddateien'}" multiple hidden>`
    const leiste = 'formatierung-'+neuId()
    const tasten = Object.entries({...werkzeuge,bild:titelBild}).filter(([name])=>!senden || name!=='bild')
    const formatierung = `<div id="${leiste}" class="schreibleiste" role="group" aria-label="Mit Markdown formatieren" ${senden?'hidden':''}>
        ${tasten.map(([name,titel]) => `<button type="button" class="symbol" data-format="${name}" title="${titel}" aria-label="${titel}" ${name==='vorschau'?'aria-pressed="false"':''}>
          ${icon(name,16)}
          ${name==='vorschau'?'<span>Vorschau</span>':''}
        </button>`).join('')}
      </div>`
    const vorschau = '<div class="schreibvorschau" hidden></div>'
    const anhaenge = '<div class="anhaenge"></div>'
    if (!senden) return `<div class="schreibfeld">${dateien}${eingabe}${vorschau}${anhaenge}${formatierung}</div>`
    return `<div class="schreibfeld kurzbeitrag">
      ${dateien}${anhaenge}
      <div class="eingabezeile">
        <button type="button" data-format="bild" title="${titelBild}" aria-label="${titelBild}">${icon('plus',16)}</button>
        ${eingabe}${vorschau}
        <button type="button" class="formatwahl" aria-expanded="false" aria-controls="${leiste}" aria-label="Textformatierung und Vorschau" title="Textformatierung und Vorschau">
          <span>Aa</span>${icon('unten',12)}
        </button>
        ${senden}
      </div>
      ${formatierung}
    </div>`
  }
  function verbinden(rahmen) {
    const feld = rahmen.querySelector('textarea')
    const ticket=seite==='feedback'
    const dateiliste=ticketDateien.get(id) || new Map()
    const volltext=()=>mitAnhaengen(feld.value)
    const dateien = rahmen.querySelector('input[type=file]')
    const anhaenge = rahmen.querySelector('.anhaenge')
    const vorschau = rahmen.querySelector('.schreibvorschau')
    const vorschauKnopf = rahmen.querySelector('[data-format=vorschau]')
    const formatierung = rahmen.querySelectorAll('[data-format]:not([data-format=vorschau])')
    const formatwahl = rahmen.querySelector('.formatwahl')
    const leiste = rahmen.querySelector('.schreibleiste')
    function werkzeugeZeigen(offen) {
      if (!offen && feld.hidden) umschalten(false)
      leiste.hidden = !offen
      formatwahl.setAttribute('aria-expanded',String(offen))
      if (offen) leiste.scrollIntoView({block:'nearest'})
    }
    function einfuegen(inhalt,auswahl) {
      const anfang = feld.selectionStart
      feld.focus()
      feld.setRangeText(inhalt,anfang,feld.selectionEnd,'end')
      if (auswahl) feld.setSelectionRange(anfang+auswahl[0],anfang+auswahl[1])
      feld.dispatchEvent(new Event('input',{bubbles:true}))
    }
    function format(name) {
      const auswahl = feld.value.slice(feld.selectionStart,feld.selectionEnd)
      const inhalt = auswahl || 'Text'
      if (name==='liste') {
        const davor = feld.value.slice(0,feld.selectionStart)
        const prefix = davor && !davor.endsWith('\n') ? '\n' : ''
        const liste = prefix+inhalt.replace(/^/gm,'- ')
        return einfuegen(liste,[prefix.length+2,liste.length])
      }
      if (name==='link') {
        const link = '['+inhalt+'](https://)'
        return einfuegen(link,[link.length-9,link.length-1])
      }
      const zeichen = name==='fett' ? '**' : '*'
      einfuegen(zeichen+inhalt+zeichen,[zeichen.length,zeichen.length+inhalt.length])
    }
    function umschalten(lesenAn) {
      feld.hidden = anhaenge.hidden = lesenAn
      vorschau.hidden = !lesenAn
      vorschau.innerHTML = lesenAn ? lesen(volltext()) : ''
      for (const taste of formatierung) taste.disabled = lesenAn
      vorschauKnopf.setAttribute('aria-pressed',String(lesenAn))
      vorschauKnopf.title = lesenAn ? 'Weiterschreiben' : 'Markdown-Vorschau'
      vorschauKnopf.querySelector('span').textContent = lesenAn ? 'Weiterschreiben' : 'Vorschau'
      if (!lesenAn) feld.focus()
      bilderAnzeigen()
    }
    async function bilderHinzufuegen(bilder) {
      if (rahmen.ariaBusy==='true') return
      rahmen.ariaBusy='true'
      try {
        for (const datei of bilder) {
          const video=seite==='feedback' && /^video\/(mp4|quicktime|webm)$/.test(datei.type)
          if (!video && !/^image\/(png|jpeg|webp|gif|avif)$/.test(datei.type)) {
            hinweis(seite==='feedback'?'Bitte wähle ein Bild oder ein Video im Format MP4, MOV oder WebM.':'Bitte wähle ein Bild im Format PNG, JPEG, WebP, GIF oder AVIF.')
            continue
          }
          if (!datei.size || datei.size>10*1024*1024) {
            hinweis('Bitte wähle eine Datei mit höchstens 10 MB.')
            continue
          }
          if (video) {
            const kopf = new Uint8Array(await datei.slice(0,12).arrayBuffer())
            const lesbar = datei.type==='video/webm'
              ? [26,69,223,163].every((b,i)=>kopf[i]===b)
              : String.fromCharCode(...kopf.slice(4,8))==='ftyp'
            if (!lesbar) { hinweis('Das Video konnte nicht gelesen werden.'); continue }
          } else {
            const bild = new Image()
            bild.src = URL.createObjectURL(datei)
            try { await bild.decode() }
            catch { hinweis('Das Bild konnte nicht gelesen werden.'); continue }
            finally { URL.revokeObjectURL(bild.src) }
          }
          const dateiId = neuId().replaceAll('-','').slice(0,16)
          const name = datei.name.replace(/\.[^.]+$/,'').replace(/[\[\]\\\r\n]/g,' ') || (video?'Video':'Bild')
          if (!feld.isConnected) return
          if (feld.hidden) umschalten(false)
          if (ticket) {
            const groesse=[...dateiliste.keys()].reduce((summe,key)=>summe+vorlaeufig.get(key).size,datei.size)
            if (dateiliste.size>=20 || groesse>20*1024*1024) {
              hinweis('Pro Beitrag sind höchstens 20 Dateien und insgesamt 20 MB möglich.')
              continue
            }
            vorlaeufig.set(dateiId,datei)
            dateiliste.set(dateiId,video?`![Video](video:${dateiId})`:`![Bild](bild:${dateiId})`)
            ticketDateien.set(id,dateiliste)
            anpassen()
            feld.focus()
            continue
          }
          vorlaeufig.set(dateiId,datei)
          const davor = feld.value.slice(0,feld.selectionStart)
          const trenner = davor && !davor.endsWith('\n') ? '\n' : ''
          einfuegen(`${trenner}![${name}](bild:${dateiId})\n`)
        }
      } catch {
        hinweis('Die Datei konnte nicht eingefügt werden.')
      } finally {
        rahmen.ariaBusy='false'
      }
    }
    let vorher = ''
    function anpassen() {
      const inhalt=volltext()
      vorschauKnopf.disabled = !laengePruefen(feld,inhalt,100000) || !inhalt.trim()
      if (ticket) {
        feld.required=!dateiliste.size
        const antwort=rahmen.querySelector('[type=submit]')
        if (antwort) antwort.disabled=!inhalt.trim()
      }
      if (feld.rows<=2 && !CSS.supports('field-sizing','content')) {
        feld.style.height='auto'
        feld.style.height=feld.scrollHeight+'px'
      }
      const bilder = [...inhalt.matchAll(verweis)]
      const stand = bilder.map(b => b[0]).join('\n')
      if (vorher===stand) return
      vorher = stand
      anhaenge.innerHTML = bilder.map(([treffer,name,id]) => {
        const video=treffer.includes('](video:')
        const titel=video?'Video entfernen':'Bild entfernen'
        const vorschau=video?`<video data-bild="${id}" playsinline muted preload="metadata"></video>`
          :`<img data-bild="${id}" alt="${text(name)}">`
        return `<button type="button" data-entfernen="${id}" title="${titel}" aria-label="${titel} · ${text(name)}">
          ${vorschau}${icon('schliessen',13)}</button>`
      }).join('')
      bilderAnzeigen()
    }
    rahmen.addEventListener('click',e => {
      const taste = e.target.closest('button')
      if (!taste) return
      if (taste===formatwahl) return werkzeugeZeigen(leiste.hidden)
      const {format:name,entfernen} = taste.dataset
      if (entfernen) {
        if (ticket && dateiliste.delete(entfernen)) {
          vorlaeufig.delete(entfernen)
          anpassen()
          return feld.focus()
        }
        const bild = [...feld.value.matchAll(verweis)].find(b => b[2]===entfernen)
        feld.setSelectionRange(bild.index,bild.index+bild[0].length)
        return einfuegen('')
      }
      if (name==='bild') dateien.click()
      else if (name==='vorschau') umschalten(vorschau.hidden)
      else if (name) format(name)
    })
    if (formatwahl) rahmen.addEventListener('keydown',e => {
      if (e.key!=='Escape' || leiste.hidden) return
      e.stopPropagation()
      werkzeugeZeigen(false)
      feld.focus()
    })
    verweise.verbinden(feld,einfuegen)
    feld.addEventListener('keydown',e => {
      if (!(e.metaKey || e.ctrlKey) || e.isComposing) return
      const aktion = {b:'fett',i:'kursiv'}[e.key.toLowerCase()]
      if (!aktion) return
      e.preventDefault()
      format(aktion)
    })
    feld.addEventListener('input',() => {
      if (feld.hidden) umschalten(false)
      anpassen()
    })
    dateien.addEventListener('change',() => {
      bilderHinzufuegen([...dateien.files])
      dateien.value=''
    })
    feld.addEventListener('paste',e => {
      if (!e.clipboardData.files.length) return
      e.preventDefault()
      bilderHinzufuegen([...e.clipboardData.files])
    })
    rahmen.addEventListener('dragover',e => {
      if (e.dataTransfer.types.includes('Files')) e.preventDefault()
    })
    rahmen.addEventListener('drop',e => {
      if (!e.dataTransfer.files.length) return
      e.preventDefault()
      bilderHinzufuegen([...e.dataTransfer.files])
    })
    feld.form?.addEventListener('submit',e => {
      const bilder=new Set([...volltext().matchAll(verweis)].map(treffer=>treffer[2]))
      const groesse=[...bilder].reduce((summe,id)=>summe+(vorlaeufig.get(id)?.size || 0),0)
      if (rahmen.ariaBusy!=='true' && groesse<=20*1024*1024) return
      e.preventDefault()
      e.stopImmediatePropagation()
      hinweis(groesse>20*1024*1024?'Bitte füge höchstens 20 MB an Dateien auf einmal hinzu.':'Die Datei wird noch verarbeitet.')
    },true)
    anpassen()
  }
  function nachher() {
    alle('.schreibfeld').forEach(verbinden)
    bilderAnzeigen()
  }
  return {lesen,mitLinks,kurz,feld,nachher,bildpaket,bestaetigen,mitAnhaengen,ticketLeeren}
})()
