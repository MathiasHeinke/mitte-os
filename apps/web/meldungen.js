// Das Fenster lebt außerhalb des Arbeitsbereichs. Ein Datenabgleich darf die Begründung nicht verwerfen.
const meldestelle=(()=>{
  const symbol='<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4c6-5 9 5 15 0v11c-6 5-9-5-15 0"/></svg>'
  const namen={fragen:'Diskussion',aufgaben:'Aufgabe',dokumente:'Artikel',feedback:'Feedback',
    nachrichten:'Private Nachricht',termine:'Termin',aufnahmen:'Aufnahme',profil:'Profil',teams:'Team',projekte:'Projekt'}
  function gesperrt(bereich,id,nr=0) {
    return profil().sperren?.includes([bereich,id,nr].join('/'))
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
        warnung.textContent=({403:'Du kannst diesen Fall nicht selbst prüfen oder melden.',
          409:bereich==='teilnahme'?'Die Auswahl hat sich geändert. Bitte öffne den Dialog erneut.':'Die Stelle hat sich geändert oder wurde schon gemeldet. Bitte prüfe den aktuellen Stand.',
          429:'Zu viele Meldungen in kurzer Zeit. Bei dringenden Fällen schreib an christian@mitte.de.'})[antwort.status]||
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
    d.querySelector('.meldeinhalt').innerHTML=`<form>
      <p>${bereich==='nachrichten'?'Die Verwaltung erhält genau diese Nachricht mit Anhängen, keinen weiteren Chatverlauf. ':bereich==='aufnahmen'?'Die Verwaltung kann diese private Aufnahme ansehen. ':bereich==='termine'?'Die Verwaltung sieht den Titel und Ort dieses privaten Termins. ':''}Die erste Meldung blendet den Inhalt für alle aus, bis die Verwaltung entscheidet. Bereits freigegebene Inhalte bleiben bei erneuter Prüfung sichtbar.</p>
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
  async function liste() {
    const d=fenster('Meldungen')
    const feld=d.querySelector('.meldeinhalt')
    feld.textContent='Meldungen werden geladen …'
    d.showModal()
    const faelle=await anfrage(d)
    if (!faelle) { feld.textContent=''; return }
    const rueckfragen=(profil().widerrufe||[]).map(w=>`<article><strong>Widerruf · ${text(w.name)}</strong>
      <p>${text(new Date(w.zeit).toLocaleString('de-DE'))} · Bitte betroffene Inhalte und Empfänger prüfen, die Verarbeitung beenden und der Person antworten.</p>
      <button class="sekundaer" type="button" data-widerruf="${w.id}" data-zeit="${text(w.zeit)}">Prüfung abgeschlossen</button></article>`).join('')
    feld.innerHTML=rueckfragen+(faelle.map(m=>{
      const offen=m.stand==='offen'
      const status=offen?(m.verdeckt?'In Prüfung · ausgeblendet':'Erneut in Prüfung'):(m.stand==='entfernt'?'Entfernt':'Freigegeben')
      const ort=namen[m.bereich]+(m.nr>0?' · Kommentar '+m.nr:m.nr<0?' · '+({dokumente:'Version ',fragen:'Entscheidung ',projekte:'Release '}[m.bereich])+(-m.nr):'')
      const pruefen=profil().verwaltung && offen
      return `<article><strong>${ort}</strong> · ${text(status)}
        <small>${text(new Date(m.gemeldet).toLocaleString('de-DE'))} · ${text(m.id)}</small>
        ${m.eigen?'<p>Von dir gemeldet</p>':m.betroffen?'<p>Dein Inhalt wurde gemeldet.</p>':''}
        ${m.grund?`<p><strong>Meldegrund</strong> · ${text(m.grund)}</p>`:''}
        ${m.text?`<blockquote>${text(m.text)}</blockquote>`:''}
        ${pruefen && m.bereich==='aufnahmen'?`<a class="textlink" target="_blank" rel="noopener noreferrer" href="/api/meldungen/${text(m.id)}/aufnahme">Gemeldete Aufnahme prüfen</a>`:''}
        ${(m.dateien||[]).map(b=>`<p><a class="textlink" target="_blank" rel="noopener noreferrer" href="/api/meldungen/${text(m.id)}/${text(b.id)}">Anhang prüfen · ${text(b.format)}</a></p>`).join('')}
        ${m.begruendung?`<p>${text(m.begruendung)}</p>`:''}
        ${pruefen?(m.eigen||m.betroffen?'<p>Ein anderes Mitglied der Verwaltung muss entscheiden.</p>':
          `<form data-fall="${text(m.id)}"><label>Begründung für beide Seiten<textarea rows="2" required minlength="5" maxlength="500" placeholder="Entscheidung erklären, keine Namen nennen"></textarea></label>
          <div class="zeile"><button type="submit" class="primaer" value="freigegeben">Freigeben</button>
          ${m.text?'<button type="submit" class="sekundaer" value="entfernt">Entfernen</button>':''}</div></form>`):''}
        </article>`
    }).join('')||'<p>Keine Meldungen vorhanden.</p>')+
      '<p>Fragen oder Einspruch? Schreib mit der Fallnummer an <a class="textlink" href="mailto:christian@mitte.de">christian@mitte.de</a>.</p>'
    for (const taste of feld.querySelectorAll('[data-widerruf]')) taste.onclick=async()=>{
      const r=await anfrage(d,{aktion:'widerruf-geprueft',konto:Number(taste.dataset.widerruf),zeit:taste.dataset.zeit},'teilnahme')
      if (r) { d.close(); planen(0); hinweis('Prüfung abgeschlossen.') }
    }
    feld.onsubmit=async e=>{
      e.preventDefault()
      e.stopPropagation()
      if (!e.submitter) return
      const r=await anfrage(d,{aktion:e.submitter.value,id:e.target.dataset.fall,begruendung:e.target.querySelector('textarea').value.trim()})
      if (!r) return
      d.close()
      planen(0)
      hinweis(r.stand==='freigegeben'?'Inhalt freigegeben.':'Inhalt entfernt.')
    }
  }
  async function teilnahme() {
    const d=fenster('Politische Meinungen')
    const feld=d.querySelector('.meldeinhalt')
    d.showModal()
    const daten=await anfrage(d,undefined,'teilnahme')
    if (!daten) return
    const aktiv=!!daten.stand?.aktiv
    feld.innerHTML=`<p>${aktiv?'Eingewilligt am '+text(new Date(daten.stand.zeit).toLocaleDateString('de-DE')):'Keine aktive Einwilligung'}</p>
      <p>${text(daten.wortlaut)}</p>
      <p>Die Entscheidung ist freiwillig. Ohne Einwilligung kannst du weiter mitarbeiten. Teile dann bitte keine politischen Meinungen.
        Ein Widerruf wirkt für die Zukunft. Der Widerruf geht zur Prüfung an die Verwaltung. Bereits geteilte Inhalte werden nicht automatisch gelöscht. <a class="textlink" href="/datenschutz/#abschnitt-5" target="_blank" rel="noopener">Mehr erfahren</a></p>
      <button class="primaer" type="button">${aktiv?'Einwilligung widerrufen':'Ausdrücklich einwilligen'}</button>`
    feld.querySelector('button').onclick=async()=>{
      const r=await anfrage(d,{fassung:daten.fassung,aktiv:!aktiv,bisher:daten.stand?.zeit??null},'teilnahme')
      if (r) { d.close(); hinweis(r.aktiv?'Einwilligung gespeichert.':'Einwilligung widerrufen.') }
    }
  }
  document.addEventListener('click',e=>{
    if (e.target.closest('[data-meinungen]')) void teilnahme()
    const taste=e.target.closest('[data-melden]')
    if (taste) melden(taste)
    if (e.target.closest('[data-meldeliste]')) void liste()
  })
  return {flagge,gruppe,gesperrt,zugang}
})()
