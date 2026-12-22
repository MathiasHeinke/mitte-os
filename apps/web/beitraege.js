// Gemeinsame Schreibfläche für Artikel, Aufgaben und Gespräche.
const beitraege = (() => {
  // https://www.npmjs.com/package/markdown-it/v/15.0.3, Lizenz in markdown-it/LICENSE.
  const markdown = markdownit({html:false, breaks:true, linkify:true})
  const bildadresse = /^bild:([a-f0-9]{16})$/
  const verweis = /!\[([^\]\n]*)\]\(bild:([a-f0-9]{16})\)/g
  const erlaubt = /^(https?:\/\/|mailto:|\/os\/|#)/i
  markdown.validateLink = url => erlaubt.test(url) || bildadresse.test(url)
  markdown.renderer.rules.image = (teile, i) => {
    const url = teile[i].attrGet('src')
    const titel = text(teile[i].content || 'Bild')
    const lokal = bildadresse.exec(url)
    // Externe Bilder erst laden, wenn jemand den Link ausdrücklich öffnet.
    if (!lokal) return `<a href="${text(url)}" rel="noreferrer">${titel}</a>`
    return `<img data-bild="${lokal[1]}" alt="${titel}" decoding="async" loading="lazy">`
  }
  function lesen(inhalt='') {
    return `<div class="lesefassung">${markdown.render(inhalt)}</div>`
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
  function bildpaket(inhalt) {
    return [...vorlaeufig].filter(([id])=>inhalt.includes('bild:'+id)).map(([id,datei])=>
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
    const bilder = alle('img[data-bild]')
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
      bild.onerror=()=>bild.replaceWith(document.createTextNode(bild.alt+' (Bild lokal nicht verfügbar)'))
      bild.src=adressen.get(id) || '/api/bilder/'+id
    })
  }
  const werkzeuge = {
    bild:'Bild hinzufügen', fett:'Fett', kursiv:'Kursiv',
    link:'Link einfügen', liste:'Aufzählung', vorschau:'Markdown-Vorschau'
  }
  function feld(eingabe,senden='') {
    const dateien = '<input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif" aria-label="Bilddateien" multiple hidden>'
    const leiste = 'formatierung-'+neuId()
    const tasten = Object.entries(werkzeuge).filter(([name])=>!senden || name!=='bild')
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
        <button type="button" data-format="bild" title="Bild hinzufügen" aria-label="Bild hinzufügen">${icon('plus',16)}</button>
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
      vorschau.innerHTML = lesenAn ? lesen(feld.value) : ''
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
          if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(datei.type)) {
            hinweis('Bitte wähle ein Bild im Format PNG, JPEG, WebP, GIF oder AVIF.')
            continue
          }
          if (datei.size>10*1024*1024) {
            hinweis('Bitte wähle ein Bild mit höchstens 10 MB.')
            continue
          }
          const bild = new Image()
          bild.src = URL.createObjectURL(datei)
          try { await bild.decode() }
          catch { hinweis('Das Bild konnte nicht gelesen werden.'); continue }
          finally { URL.revokeObjectURL(bild.src) }
          const id = neuId().replaceAll('-','').slice(0,16)
          const name = datei.name.replace(/\.[^.]+$/,'').replace(/[\[\]\\\r\n]/g,' ') || 'Bild'
          if (!feld.isConnected) return
          vorlaeufig.set(id,datei)
          if (feld.hidden) umschalten(false)
          const davor = feld.value.slice(0,feld.selectionStart)
          const trenner = davor && !davor.endsWith('\n') ? '\n' : ''
          einfuegen(`${trenner}![${name}](bild:${id})\n`)
        }
      } catch {
        hinweis('Das Bild konnte nicht eingefügt werden.')
      } finally {
        rahmen.ariaBusy='false'
      }
    }
    let vorher = ''
    function anpassen() {
      vorschauKnopf.disabled = !feld.value.trim()
      if (feld.rows<=2 && !CSS.supports('field-sizing','content')) {
        feld.style.height='auto'
        feld.style.height=feld.scrollHeight+'px'
      }
      const bilder = [...feld.value.matchAll(verweis)]
      const stand = bilder.map(b => b[0]).join('\n')
      if (vorher===stand) return
      vorher = stand
      anhaenge.innerHTML = bilder.map(([,name,id]) => `<button type="button" data-entfernen="${id}" title="Bild entfernen" aria-label="Bild entfernen · ${text(name)}">
        <img data-bild="${id}" alt="${text(name)}">${icon('schliessen',13)}</button>`).join('')
      bilderAnzeigen()
    }
    rahmen.addEventListener('click',e => {
      const taste = e.target.closest('button')
      if (!taste) return
      if (taste===formatwahl) return werkzeugeZeigen(leiste.hidden)
      const {format:name,entfernen} = taste.dataset
      if (entfernen) {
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
      const bilder=new Set([...feld.value.matchAll(verweis)].map(treffer=>treffer[2]))
      const groesse=[...bilder].reduce((summe,id)=>summe+(vorlaeufig.get(id)?.size || 0),0)
      if (rahmen.ariaBusy!=='true' && groesse<=20*1024*1024) return
      e.preventDefault()
      e.stopImmediatePropagation()
      hinweis(groesse>20*1024*1024?'Bitte füge höchstens 20 MB Bilder auf einmal hinzu.':'Das Bild wird noch verarbeitet.')
    },true)
    anpassen()
  }
  function nachher() {
    alle('.schreibfeld').forEach(verbinden)
    bilderAnzeigen()
  }
  return {lesen,kurz,feld,nachher,bildpaket,bestaetigen}
})()
