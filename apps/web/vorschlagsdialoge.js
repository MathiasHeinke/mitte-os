// Dialoge wie bei Terminen: zuerst die Eingabe, dann Empfänger und genau
// eine Bestätigung. Beim Schließen kehrt der Fokus zum Auslöser zurück.
const vorschlagsdialoge=(()=>{
  function dialog(titel,inhalt,aktion,erledigen) {
    const ausloeser=document.activeElement
    const fenster=document.createElement('dialog')
    fenster.className='termin-dialog vorschlagsdialog'
    fenster.setAttribute('aria-labelledby','vorschlag-kopf')
    fenster.innerHTML=`<form><div class="termin-inhalt"><h2 id="vorschlag-kopf">${text(titel)}</h2>${inhalt}</div>
      <p class="termin-fehler" role="alert"></p>
      <div class="termin-aktionen"><button type="button" class="weiter">Abbrechen</button>
      <button type="submit" class="primaer">${text(aktion)}</button></div></form>`
    document.body.append(fenster)
    const form=fenster.querySelector('form')
    const taste=form.querySelector('button[type=submit]')
    const warnung=form.querySelector('[role=alert]')
    const zurueck=form.querySelector('.termin-aktionen .weiter')
    zurueck.onclick=()=>fenster.close()
    fenster.oncancel=e=>{if(form.hasAttribute('aria-busy')) e.preventDefault()}
    fenster.onclose=()=>{
      fenster.remove()
      if(ausloeser?.isConnected && document.activeElement===document.body) ausloeser.focus({preventScroll:true})
    }
    fenster.onkeydown=e=>e.stopPropagation()
    form.onsubmit=async e=>{
      e.preventDefault()
      if(taste.disabled || form.hasAttribute('aria-busy')) return
      warnung.textContent=''
      const felder=Object.fromEntries(new FormData(form))
      taste.disabled=zurueck.disabled=true
      form.setAttribute('aria-busy','true')
      try {
        const danach=await erledigen(felder)
        fenster.close()
        danach?.()
      } catch(fehler) {
        warnung.textContent=fehler.message
        if(fehler.status===409 && !form.querySelector('[data-neuladen]')) {
          const neu=document.createElement('button')
          neu.type='button'
          neu.className='weiter'
          neu.dataset.neuladen=''
          neu.textContent='Aktuellen Stand laden'
          neu.onclick=()=>{fenster.close();globalThis.mitteVorschlaege.aktualisieren()}
          warnung.after(neu)
        }
      } finally {
        form.removeAttribute('aria-busy')
        taste.disabled=zurueck.disabled=false
      }
    }
    fenster.showModal()
    return form
  }
  function einladen(info,mitglieder,senden) {
    const bisher=info.mitglieder.map(k=>k.id)
    const personen=mitglieder.filter(p=>p.konto && p.status==='aktiv' && !bisher.includes(p.konto))
    const form=dialog('Wen möchtest du einladen?',`<input type="search" aria-label="Mitglied suchen" placeholder="Name eingeben …" autofocus autocomplete="off">
      <div class="vorschlag-treffer"></div>
      <small>Eingeladene sehen auch frühere Vorschläge und Rückmeldungen. Private Entwürfe bleiben bei dir. Es wird keine E-Mail verschickt.</small>`,
      'Einladen',({person})=>senden(Number(person)))
    const suche=form.querySelector('input'),liste=form.querySelector('.vorschlag-treffer')
    const taste=form.querySelector('button[type=submit]')
    const anzeigen=()=>{
      const filter=suche.value.trim().toLocaleLowerCase('de')
      const treffer=personen.filter(p=>p.name.toLocaleLowerCase('de').includes(filter))
      taste.disabled=true
      liste.innerHTML=treffer.slice(0,8).map(p=>`<label>${bild(p.name)} ${text(p.name)}
        <input type="radio" name="person" value="${p.konto}" required></label>`).join('')||
        '<p>Kein weiteres Mitglied gefunden.</p>'
      if(treffer.length>8) liste.insertAdjacentHTML('beforeend','<small>Weitere Namen findest du über die Suche.</small>')
    }
    suche.oninput=anzeigen
    liste.onchange=()=>{taste.disabled=false}
    anzeigen()
  }
  function entwurf({titel,vorlage,entwurf,empfang,ki,auftrag,lokal,senden}) {
    const feld=entwurf?`<details><summary>Änderungen ansehen</summary><pre tabindex="0">${text(entwurf.patch)}</pre></details>`:
      `<details><summary>Git-Diff einfügen</summary>
        <label>Änderungen gegen den Ausgangsstand<textarea name="patch" maxlength="39999" spellcheck="false" rows="4" placeholder="git diff ausgang -- apps/web"></textarea></label>
        <small>Nur die Änderungen, keine Zugangsdaten oder privaten Notizen.</small></details>`
    const form=dialog(titel,`${vorlage?`<small>Ausgehend von „${text(vorlage.titel)}“ · Fassung ${vorlage.nummer}</small>`:''}
      ${!entwurf?`<div class="vorschlag-wege">
        ${lokal?'<button type="button" class="sekundaer" data-lokal>Mit KI entwerfen</button>':''}
        <button type="button" class="weiter" data-extern>Auftrag für eigene KI kopieren</button></div>
        <div class="vorschlag-auftrag" hidden><label>Auftrag zum Kopieren<textarea readonly rows="4">${text(auftrag)}</textarea></label></div>`:''}
      <label>Titel<input name="titel" autofocus required maxlength="120" value="${text(ki.titel)}"></label>
      <label>Was ändert sich?<textarea name="inhalt" required maxlength="6000" rows="4">${text(ki.inhalt)}</textarea></label>
      ${feld}<small>Für ${text(empfang)} und später Eingeladene. Geteilt werden Titel, Beschreibung und Änderungen, kein privater Chat.</small>`,
      'Vorschlag teilen',senden)
    const extern=form.querySelector('[data-extern]')
    if(extern) extern.onclick=async()=>{
      try {await navigator.clipboard.writeText(auftrag);extern.textContent='Auftrag kopiert'}
      catch {
        form.querySelector('.vorschlag-auftrag').hidden=false
        form.querySelector('textarea[readonly]').select()
      }
    }
    const lokalTaste=form.querySelector('[data-lokal]')
    if(lokalTaste) {
      const oeffnen=async aktion=>{
        if(form.hasAttribute('aria-busy')) return
        const tasten=[...form.querySelectorAll('button')]
        for(const t of tasten) t.disabled=true
        form.setAttribute('aria-busy','true')
        const status=form.querySelector('[role=alert]')
        status.textContent='Entwurf öffnen …'
        let naechsterFokus
        try {
          const r=await lokal(form.elements.inhalt.value,aktion)
          status.textContent=''
          if(r?.auswahl) {
            const wege=form.querySelector('.vorschlag-wege')
            wege.innerHTML=`<button type="button" class="sekundaer">Privaten Entwurf öffnen</button>
              <button type="button" class="weiter">Neu ansetzen</button>
              <small>Beim Neuansatz bleibt die bisherige Fassung im Verlauf.</small>`
            for(const [i,t] of [...wege.querySelectorAll('button')].entries())
              t.onclick=()=>oeffnen({name:i?'neu':'behalten',version:r.version})
            naechsterFokus=wege.querySelector('button')
          } else if(r===true) {
            form.closest('dialog').close()
            naechsterFokus=document.querySelector('.werkbank textarea')||document.querySelector('.werkbank .ki-bild,.werkbank .ki-kopf button')
          }
        } catch(e) {status.textContent=e.message}
        finally {
          form.removeAttribute('aria-busy')
          for(const t of tasten) t.disabled=false
          naechsterFokus?.focus({preventScroll:true})
        }
      }
      lokalTaste.onclick=()=>oeffnen()
    }
    if(!entwurf && ki.patch) {
      form.elements.patch.value=ki.patch
      form.elements.patch.closest('details').open=true
    }
    form.oninput=()=>{
      ki.titel=form.elements.titel.value
      ki.inhalt=form.elements.inhalt.value
      ki.patch=form.elements.patch?.value
    }
    return form
  }
  function auswahl(f,grund,merken,senden) {
    const form=dialog('Diesen Vorschlag auswählen?',`<p>${text(f.titel)} · Fassung ${f.nummer} von ${text(f.autor.name)}</p>
      <label>Warum diese Fassung?<textarea name="grund" required maxlength="500" rows="3" autofocus>${text(grund)}</textarea></label>
      <small>Die Beteiligten sehen die Entscheidung. Der Code bleibt unverändert.</small>`,'Auswählen',({grund})=>senden(grund))
    form.oninput=()=>merken(form.elements.grund.value)
  }
  function entfernen(m,senden) {
    dialog('Zugang beenden?',`<p>${text(m.name)} kann die Vorschläge und Rückmeldungen nicht mehr abrufen. Bereits erhaltene Kopien bleiben bestehen.</p>`,'Zugang beenden',senden)
  }
  return {einladen,entwurf,auswahl,entfernen}
})()
