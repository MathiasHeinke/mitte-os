// Die Meldung bleibt im Dialog. Eine Prüfung im Verlauf darf keine vertraulichen Daten im Beitrag speichern.
const meldestelle=(()=>{
  const symbol='<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4c6-5 9 5 15 0v11c-6 5-9-5-15 0"/></svg>'
  const namen={fragen:'Diskussion',aufgaben:'Aufgabe',dokumente:'Artikel',feedback:'Feedback',
    nachrichten:'Private Nachricht',termine:'Termin',aufnahmen:'Aufnahme',profil:'Profil',teams:'Team',projekte:'Projekt'}
  function gesperrt(bereich,id,nr=0) {
    return profil().sperren?.includes([bereich,id,nr].join('/'))
  }
  function zeitpunkt(zeit,person) {
    if (!zeit) return ''
    const datum=new Date(zeit)
    const tag=datum.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'})
    const uhr=datum.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})
    return `Gemeldet am ${tag} um ${uhr} Uhr${person?' von\u00a0'+text(person):''}`
  }
  function prueftaste(fall,titel,stil='textlink') {
    return `<button type="button" class="${stil}" data-pruefen="${text(fall.id)}">${titel}</button>`
  }
  function hinweiszeile(zeit,person,erneut=false) {
    return `<div class="meldestatus">${symbol}<div><strong>${erneut?'Erneut in Prüfung':'In Prüfung'}</strong>
      <span>${zeitpunkt(zeit,person)}</span></div></div>`
  }
  function stelle(bereich,id,nr=0) {
    const info=profil().meldeinfos?.[[bereich,id,nr].join('/')]
    const fall=profil().pruefstellen?.find(m=>m.bereich===bereich && m.eintrag===id && m.nr===nr)
    if (!fall && !gesperrt(bereich,id,nr)) return ''
    return `<div class="meldehinweis"${fall?' data-pruefstelle="'+text(fall.id)+'"':''}>
      ${info || !fall?hinweiszeile(info?.zeit,info?.eigen?'dir':''):''}
      ${fall?prueftaste(fall,info?'Prüfen':'Erneut prüfen'):''}</div>`
  }
  function flagge(bereich,id,person,nr=0,stand) {
    if (!profil().sperren || !id || person===profil().name || gesperrt(bereich,id,nr)) return ''
    const label=(nr>0?'Kommentar':nr<0 && bereich==='fragen'?'Entscheidung':nr<0 && bereich==='projekte'?'Release':namen[bereich])+' melden'
    return `<button class="symbol meldeflagge" type="button" aria-label="${label}" title="${label}" aria-haspopup="dialog"
      data-melden="${text(bereich)}" data-eintrag="${text(id)}" data-nr="${nr}" data-fassung="${stand??fassungen[bereich+'/'+id]}">${symbol}</button>`
  }
  function gruppe(aktion,flagge) {
    return flagge?`<div class="zeile">${flagge}${aktion}</div>`:aktion
  }
  function zugang(konto,start=false) {
    const n=konto.offeneMeldungen||0
    if (!konto.sperren || (start && !n && !konto.widerrufe?.length)) return ''
    const titel=start?(konto.widerrufe?.length?'Widerrufe prüfen':n===1?'Eine Meldung prüfen':n+' Meldungen prüfen'):'Meldungen'
    if (start && n===1 && !konto.widerrufe?.length && konto.pruefstellen?.length===1) {
      return prueftaste(konto.pruefstellen[0],symbol+titel,'meldestart')
    }
    return `<button type="button" data-meldeliste aria-haspopup="dialog" class="${start?'meldestart':'menuepunkt'}">${symbol}${titel}</button>`
  }
  function fenster(titel) {
    const d=document.createElement('dialog')
    d.className='meldefenster'
    d.setAttribute('aria-labelledby','meldetitel')
    d.innerHTML=`<div class="verteilt"><h2 id="meldetitel">${titel}</h2><button class="symbol" type="button" aria-label="Schließen">${icon('schliessen',16)}</button></div>
      <div class="meldeinhalt"></div><p role="alert"></p>`
    d.querySelector('button').onclick=()=>d.close()
    d.onclose=()=>d.remove()
    document.body.append(d)
    return d
  }
  async function anfrage(d,daten,bereich='meldungen') {
    const warnung=d.querySelector('[role=alert]')
    warnung.textContent=''
    if (d.inert) return
    const konto=profil().id
    d.inert=true
    try {
      const antwort=await fetch('/api/'+bereich,{method:daten?'PUT':'GET',cache:'no-store',
        headers:{'X-Mitte-Profil':String(konto),'Content-Type':'application/json'},body:JSON.stringify(daten)})
      if (!antwort.ok) {
        if (d.id==='teilnahme-einstieg' && antwort.status===409) return location.reload()
        warnung.textContent=({403:'Du kannst diesen Fall nicht selbst prüfen oder melden.',
          409:bereich==='teilnahme'?'Die Auswahl hat sich geändert. Bitte öffne den Dialog erneut.':'Die Stelle hat sich geändert oder wurde schon gemeldet. Bitte prüfe den aktuellen Stand.',
          503:bereich==='meldungen'?'Meldungen sind gerade nicht verfügbar. Bitte versuche es erneut oder schreib an christian@mitte.de.':undefined,
          429:bereich==='teilnahme'?'Zu viele Versuche. Bitte warte einen Moment.':'Zu viele Meldungen in kurzer Zeit. Bei dringenden Fällen schreib an christian@mitte.de.'})[antwort.status]||
          'Bitte prüfe deine Angaben und versuche es erneut.'
        return
      }
      const ergebnis=await antwort.json()
      if (profil().id===konto && d.isConnected) return ergebnis
    } catch { warnung.textContent=bereich==='teilnahme'?'Verbindung fehlgeschlagen. Bitte prüfe den Stand erneut.':'Verbindung fehlgeschlagen. Prüfe unter „Meldungen“, ob der Vorgang angekommen ist.' }
    finally { d.inert=false }
  }
  function melden(taste) {
    const {melden:bereich,eintrag,nr,fassung}=taste.dataset
    const privat=['nachrichten','termine','aufnahmen'].includes(bereich)
    const d=fenster(taste.title)
    const mitName=['fragen','aufgaben','feedback','dokumente'].includes(bereich)
    d.querySelector('.meldeinhalt').innerHTML=`<form>
      <p>${bereich==='nachrichten'?'Die Verwaltung erhält genau diese Nachricht mit Anhängen, keinen weiteren Chatverlauf. ':bereich==='aufnahmen'?'Die Verwaltung kann diese private Aufnahme ansehen. ':bereich==='termine'?'Die Verwaltung sieht den Titel und Ort dieses privaten Termins. ':''}Die erste Meldung blendet den Inhalt für alle aus, bis die Verwaltung entscheidet. Bereits freigegebene Inhalte bleiben bei erneuter Prüfung sichtbar.${mitName?' Wer den Fall prüft, sieht deinen Namen. Andere Mitglieder sehen ihn in der Meldung nicht.':''}</p>
      <label>Was sollen wir prüfen?<textarea required minlength="5" maxlength="500" rows="3" placeholder="Beschreibe kurz die Stelle und den Grund."></textarea></label>
      <label class="meldewahl"><input type="checkbox" required>Ich melde nach bestem Wissen und Gewissen.${privat?' Dieser Inhalt darf zur Prüfung weitergegeben werden.':''}</label>
      <div class="zeile"><button class="primaer" type="submit">Meldung senden</button><button type="button" class="weiter">Abbrechen</button></div></form>`
    const form=d.querySelector('form')
    form.querySelector('button[type=button]').onclick=()=>d.close()
    form.onsubmit=async e=>{
      e.preventDefault()
      e.stopPropagation()
      const r=await anfrage(d,{aktion:'melden',bereich,eintrag,nr:Number(nr),fassung:Number(fassung),
        grund:form.querySelector('textarea').value.trim(),bestaetigt:form.querySelector('input').checked,privat})
      if (!r) return
      d.close()
      planen(0)
      if (bereich==='termine' || bereich==='aufnahmen') termine.anzeigen()
      hinweis(r.verdeckt?'Gemeldet und vorläufig ausgeblendet.':'Zur erneuten Prüfung gemeldet.')
    }
    d.showModal()
  }
  function entscheidungsfeld(m) {
    return `<form data-fall="${text(m.id)}"><label>Begründung für beide Seiten<textarea rows="2" required minlength="5" maxlength="500" placeholder="Entscheidung erklären, keine Namen nennen"></textarea></label>
          <div class="zeile"><button type="submit" class="primaer" value="freigegeben">Freigeben</button>
          ${m.text?'<button type="submit" class="sekundaer" value="entfernt">Entfernen</button>':''}</div></form>`
  }
  function anhaenge(m) {
    return (m.dateien||[]).map(b=>`<p><a class="textlink" target="_blank" rel="noopener noreferrer" href="/api/meldungen/${text(m.id)}/${text(b.id)}">Anhang prüfen · ${text(b.format)}</a></p>`).join('')
  }
  async function entscheiden(e,d) {
    e.preventDefault()
    e.stopPropagation()
    if (!e.submitter) return
    const r=await anfrage(d,{aktion:e.submitter.value,id:e.target.dataset.fall,begruendung:e.target.querySelector('textarea').value.trim()})
    if (!r) return
    if (d instanceof HTMLDialogElement) d.close()
    else {
      pruefungen.delete(d.dataset.fall)
      d.textContent=r.stand==='freigegeben'?'Inhalt freigegeben.':'Inhalt entfernt.'
    }
    planen(0)
    hinweis(r.stand==='freigegeben'?'Inhalt freigegeben.':'Inhalt entfernt.')
  }
  // Nur im aktuellen Fenster halten. Der Link enthält weder den Meldegrund noch die Fallnummer.
  const pruefungen=new Map()
  function platz(fall) {
    return document.querySelector('[data-pruefstelle="'+CSS.escape(fall)+'"]')
  }
  function nachher() {
    for (const [fall,feld] of pruefungen) {
      const ort=platz(fall)
      if (ort && profil().verwaltung) ort.replaceWith(feld)
      else pruefungen.delete(fall)
    }
  }
  async function pruefen(taste) {
    const fall=taste.dataset.pruefen
    const m=profil().pruefstellen?.find(f=>f.id===fall)
    taste.closest('dialog')?.close()
    if (!m) return hinweis('Diese Meldung ist nicht mehr offen.')
    const vorhanden=pruefungen.get(fall)
    if (vorhanden) {
      vorhanden.focus()
      return
    }
    if (!platz(fall)) {
      const pfad={fragen:'frage',aufgaben:'aufgabe',feedback:'feedback',dokumente:'wissen'}[m.bereich]
      const zusatz=m.nr>0?'?kommentar='+m.nr:m.nr<0?'/v'+(-m.nr):''
      navigieren(pfad+'/'+m.eintrag+zusatz)
    }
    const ort=platz(fall)
    if (!ort) return hinweis('Die Stelle hat sich geändert. Bitte öffne die Meldungen erneut.')
    const feld=document.createElement('section')
    feld.className='meldepruefung'
    feld.dataset.fall=fall
    feld.tabIndex=-1
    feld.setAttribute('aria-label','Meldung prüfen')
    feld.innerHTML='<p role="status">Meldung wird geladen …</p><p role="alert"></p>'
    pruefungen.set(fall,feld)
    ort.replaceWith(feld)
    const faelle=await anfrage(feld,undefined,'meldungen?fall='+encodeURIComponent(fall))
    if (!feld.isConnected) return
    if (!faelle?.length) {
      pruefungen.delete(fall)
      ort.querySelector('[role=alert]')?.remove()
      ort.append(feld.querySelector('[role=alert]'))
      feld.replaceWith(ort)
      if (faelle) { planen(0); hinweis('Diese Meldung ist nicht mehr offen.') }
      return
    }
    const eintrag=faelle[0]
    feld.innerHTML=`${hinweiszeile(eintrag.gemeldet,eintrag.meldeperson,!eintrag.verdeckt)}
      ${eintrag.verdeckt && eintrag.text?`<blockquote>${text(eintrag.text)}</blockquote>`:''}
      ${anhaenge(eintrag)}
      <p class="meldegrund"><strong>Meldegrund</strong> · ${text(eintrag.grund)}</p>
      ${entscheidungsfeld(eintrag)}<p role="alert"></p>`
    feld.onsubmit=e=>entscheiden(e,feld)
    feld.focus({preventScroll:true})
    const kommentar=feld.closest('.beitragszeile')
    if (kommentar) beitragZeigen(kommentar)
    else feld.scrollIntoView({block:'nearest'})
  }
  async function liste() {
    const d=fenster('Meldungen')
    const feld=d.querySelector('.meldeinhalt')
    feld.textContent='Meldungen werden geladen …'
    d.showModal()
    const faelle=await anfrage(d)
    if (!faelle) { feld.textContent=''; return }
    const rueckfragen=(profil().widerrufe||[]).map(w=>`<article><strong>Widerruf · ${text(w.name)}</strong>
      <p>${text(new Date(w.zeit).toLocaleString('de-DE'))} · Bitte die betroffene Verarbeitung sofort stoppen.</p>
      <label><input type="checkbox" data-geprueft> Inhalte, Stimmen und Empfänger geprüft, nötige Einschränkungen, Löschungen und Mitteilungen veranlasst und der Person geantwortet.</label>
      <button class="sekundaer" type="button" data-widerruf="${w.id}" data-zeit="${text(w.zeit)}">Prüfung abgeschlossen</button></article>`).join('')
    feld.innerHTML=rueckfragen+(faelle.map(m=>{
      const offen=m.stand==='offen'
      const status=offen?(m.verdeckt?'In Prüfung · ausgeblendet':'Erneut in Prüfung'):(m.stand==='entfernt'?'Entfernt':'Freigegeben')
      const ort=namen[m.bereich]+(m.nr>0?' · Kommentar '+m.nr:m.nr<0?' · '+({dokumente:'Version ',fragen:'Entscheidung ',projekte:'Release '}[m.bereich])+(-m.nr):'')
      const pruefen=profil().verwaltung && offen
      if (pruefen && profil().pruefstellen?.some(f=>f.id===m.id)) {
        const eintrag=daten[m.bereich]?.find(e=>e.id===m.eintrag)
        const titel=m.bereich==='dokumente'?eintrag?.fassungen.at(-1)?.titel:eintrag?.titel
        return `<article><strong>${text(titel && titel!=='In Prüfung'?titel:ort)}</strong>
          <small>${text(ort)} · ${zeitpunkt(m.gemeldet)}</small>
          ${prueftaste(m,m.nr>0?'Zum Kommentar':'Zum Beitrag')}</article>`
      }
      return `<article><strong>${ort}</strong> · ${text(status)}
        <small>${text(new Date(m.gemeldet).toLocaleString('de-DE'))} · ${text(m.id)}</small>
        ${m.eigen?'<p>Von dir gemeldet</p>':m.betroffen?'<p>Dein Inhalt wurde gemeldet.</p>':''}
        ${m.grund?`<p><strong>Meldegrund</strong> · ${text(m.grund)}</p>`:''}
        ${m.text?`<blockquote>${text(m.text)}</blockquote>`:''}
        ${pruefen && m.bereich==='aufnahmen'?`<a class="textlink" target="_blank" rel="noopener noreferrer" href="/api/meldungen/${text(m.id)}/aufnahme">Gemeldete Aufnahme prüfen</a>`:''}
        ${anhaenge(m)}
        ${m.begruendung?`<p>${text(m.begruendung)}</p>`:''}
        ${pruefen?(m.eigen||m.betroffen?'<p>Ein anderes Mitglied der Verwaltung muss entscheiden.</p>':
          entscheidungsfeld(m)):''}
        </article>`
    }).join('')||'<p>Keine Meldungen vorhanden.</p>')+
      '<p>Fragen oder Einspruch? Schreib mit der Fallnummer an <a class="textlink" href="mailto:christian@mitte.de">christian@mitte.de</a>.</p>'
    for (const taste of feld.querySelectorAll('[data-widerruf]')) taste.onclick=async()=>{
      const bestaetigung=taste.closest('article').querySelector('[data-geprueft]')
      if (!bestaetigung.checked) {
        d.querySelector('[role=alert]').textContent='Bitte schließe die Prüfung erst nach den genannten Schritten ab.'
        bestaetigung.focus()
        return
      }
      const r=await anfrage(d,{aktion:'widerruf-geprueft',konto:Number(taste.dataset.widerruf),zeit:taste.dataset.zeit,bestaetigt:true},'teilnahme')
      if (r) { d.close(); planen(0); hinweis('Prüfung abgeschlossen.') }
    }
    feld.onsubmit=e=>entscheiden(e,d)
  }
  async function teilnahme() {
    const d=fenster('Politische Meinungen')
    const feld=d.querySelector('.meldeinhalt')
    d.showModal()
    const daten=await anfrage(d,undefined,'teilnahme')
    if (!daten) return
    const aktiv=daten.stand?.aktiv===true
    const frueher=aktiv && daten.stand.fassung!==daten.fassung
    const status=frueher?'Du hast einer früheren Fassung zugestimmt. Für den Arbeitsbereich fehlt deine aktuelle Einwilligung.':
      aktiv?'Eingewilligt am '+text(new Date(daten.stand.zeit).toLocaleDateString('de-DE')):'Keine aktive Einwilligung'
    feld.innerHTML=`<p>${status}</p>
      <p>${frueher?'Aktuelle Fassung · ':''}${text(daten.wortlaut)}</p>
      <p>Die aktuelle Einwilligung ist Voraussetzung für den Arbeitsbereich. Nach einem Widerruf kannst du weiterhin dein Konto verwalten und dich abmelden.
        Ein Widerruf wirkt für die Zukunft. Der Widerruf geht zur Prüfung an die Verwaltung. Bereits geteilte Inhalte werden nicht automatisch gelöscht. <a class="textlink" href="/datenschutz/#meinungen" target="_blank" rel="noopener">Mehr erfahren</a></p>
      <button class="primaer" type="button" data-zustimmung="${!aktiv || frueher}">${aktiv && !frueher?'Einwilligung widerrufen':'Ausdrücklich einwilligen'}</button>
      ${frueher?'<button class="textlink" type="button" data-zustimmung="false">Frühere Einwilligung widerrufen</button>':''}`
    for (const taste of feld.querySelectorAll('[data-zustimmung]')) taste.onclick=async()=>{
      const r=await anfrage(d,{fassung:daten.fassung,aktiv:taste.dataset.zustimmung==='true',bisher:daten.stand?.zeit??null},'teilnahme')
      if (r) location.reload()
    }
  }
  document.addEventListener('click',e=>{
    if (e.target.closest('[data-meinungen]')) void teilnahme()
    const taste=e.target.closest('[data-melden]')
    if (taste) melden(taste)
    const ziel=e.target.closest('[data-pruefen]')
    if (ziel) void pruefen(ziel)
    if (e.target.closest('[data-meldeliste]')) void liste()
  })
  // Die Kontoseite hat keinen Zugriff auf den Datenstand des Arbeitsbereichs.
  async function einstieg(konto) {
    const name='Mein Konto'
    kontenLaden({konten:[{konto:konto.id,name,status:'aktiv'}]},{...konto,name,staging:true,sperren:[]})
    const seite=$('#seite')
    document.body.classList.add('nur-konto')
    seite.removeAttribute('aria-busy')
    function verwalten() {
      seite.innerHTML='<button class="textlink" id="zum-einstieg">← Zum Arbeitsbereich</button>'+kontoSeite('sicherheit')
      $('#zum-einstieg').onclick=anzeigen
      profilVerbinden()
    }
    async function anzeigen() {
      seite.innerHTML=`<form id="teilnahme-einstieg" autocomplete="off" aria-labelledby="teilnahmetitel">
        <h1 id="teilnahmetitel">Politische Meinungen</h1>
        <p>Für den Arbeitsbereich von MITTE OS brauchen wir deine ausdrückliche Einwilligung.</p>
        <p id="wortlaut"></p>
        <p>Du kannst jederzeit unter „Sicherheit“ oder per E-Mail widerrufen. Ohne Einwilligung kannst du dein Konto verwalten und dich abmelden.</p>
        <p><a class="textlink" href="/datenschutz/#meinungen" target="_blank" rel="noopener">Datenschutz</a> ·
          <a class="textlink" href="/teilnahme/" target="_blank" rel="noopener">Teilnahmeregeln</a></p>
        <p role="alert"></p>
        <button class="primaer" type="submit" disabled>Einwilligen und fortfahren</button>
        <div class="verteilt"><button type="button" class="textlink" id="konto-verwalten">Konto verwalten</button>
          <button type="button" class="textlink" id="konto-abmelden">Abmelden</button></div>
      </form>`
      const form=$('#teilnahme-einstieg')
      $('#konto-verwalten').onclick=verwalten
      $('#konto-abmelden').onclick=abmelden
      const daten=await anfrage(form,undefined,'teilnahme')
      if (!form.isConnected) return
      const weiter=form.querySelector('[type=submit]')
      if (daten) $('#wortlaut').textContent=daten.wortlaut
      else weiter.textContent='Erneut versuchen'
      weiter.disabled=false
      form.onsubmit=async e=>{
        e.preventDefault()
        e.stopPropagation()
        if (form.inert) return
        if (!daten) return anzeigen()
        const r=await anfrage(form,{fassung:daten.fassung,bisher:daten.stand?.zeit??null,aktiv:true},'teilnahme')
        if (r) location.reload()
      }
    }
    if (location.pathname==='/os/konto/sicherheit') return verwalten()
    await anzeigen()
  }
  return {flagge,gruppe,gesperrt,zugang,stelle,nachher,einstieg}
})()
