// Bewerbungen gehören nicht zum gemeinsamen Stand. Sie werden nur für die Verwaltung geladen.
const bewerbungen = (() => {
  const basis='mitglieder/bewerbungen'
  const geladen=new Map(), entwuerfe=new Map()
  const zustaende={eingegangen:'Eingegangen',pruefung:'In Prüfung',rueckfrage:'Rückfrage offen',zugesagt:'Zugesagt',abgesagt:'Abgesagt'}
  const verlaufstexte={eingereicht:'Bewerbung eingereicht',webantwort:'Antwort über MITTE',mailantwort:'Antwort per E-Mail',
    'mcp-bestaetigt':'KI-Entwurf bestätigt','post-zusage':'Zusage gesendet',
    'post-frage':'Rückfrage gesendet','post-absage':'Absage gesendet','post-nachricht':'Nachricht gesendet',eingang:'Bewerbung eingetragen',pruefung:'Prüfung begonnen',rueckfrage:'Rückfrage vermerkt',antwort:'Antwort eingetragen',
    zusage:'Zugesagt',absage:'Abgesagt',oeffnen:'Entscheidung wieder geöffnet',einladung:'Einladung verschickt'}
  let laeuft=false, anfrage=0

  const verfuegbar=()=>profil().verwaltung && profil().staging && !profil().testbetrieb
  const schluessel=(nummer='')=>profil().id+'/'+nummer
  const stand=b=>zustaende[b.zustand]+(b.beigetreten?' · Beigetreten':b.eingeladen?' · Eingeladen':'')
  const tag=wert=>datum(wert+'T12:00:00')
  const heute=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'})
  const senden=(aktion,titel,stil='sekundaer')=>`<button type="submit" name="aktion" value="${aktion}" class="${stil}">${titel}</button>`
  const name=nummer=>nummer==='neu'?'Neue Bewerbung':geladen.get(schluessel(nummer))?.name||'Bewerbung'

  function seite(nummer) {
    if (!profil().verwaltung) return kontoinhalt('Bewerbungen','<p>Nur die Verwaltung kann Bewerbungen sehen.</p>')
    if (profil().testbetrieb) return kontoinhalt('Bewerbungen',
      '<p>Die Testversion zeigt keine Bewerbungen. <a class="quelle" href="https://mitte.de/os/mitglieder/bewerbungen">Auf mitte.de öffnen</a></p>')
    if (!profil().staging) return kontoinhalt('Bewerbungen',
      '<p>In der lokalen Version gibt es keine Bewerbungen. Zum Testen brauchst du den Staging-Dienst mit einer eigenen Datenbank.</p>')
    if (nummer==='neu') return neu()
    const wert=geladen.get(schluessel(nummer))
    if (!wert || wert.fehler) return kontoinhalt(nummer?'Bewerbung':'Bewerbungen',
      `<p role="status">${wert?.fehler||'Wird geladen …'}</p>`)
    return nummer?einzeln(wert):liste(wert)
  }

  function liste(alle) {
    const offen=alle.filter(b=>!['zugesagt','abgesagt'].includes(b.zustand))
    const entschieden=alle.filter(b=>!offen.includes(b))
    const gruppe=(titel,liste,leer)=>`<h2 class="bewerbungsgruppe">${titel}</h2>
      <div class="liste">${liste.map(b=>`<a class="reihe" href="/os/${basis}/${b.id}">
        <span class="beschreibung"><strong>${text(b.name)}</strong><small>${stand(b)} ${punkt} Eingang ${tag(b.eingang)}</small></span>
      </a>`).join('')||`<p class="leer">${leer}</p>`}</div>`
    return kopf('Bewerbungen',`<a class="zeile primaer" href="/os/${basis}/neu">${icon('plus',16)}Bewerbung eintragen</a>`)+
      gruppe('Offen',offen,'Keine offenen Bewerbungen.')+gruppe('Entschieden',entschieden,'Noch keine Entscheidungen.')
  }

  function neu() {
    const e=entwuerfe.get(schluessel('neu'))||{}
    return kontoinhalt('Neue Bewerbung',`
      <p class="leise">Übertrage nur, was ihr für die Bewerbung braucht. Lass Telefonnummern, Geburtsdaten und Anhänge weg.</p>
      <label>Name<input name="name" required data-grenze="100" autocomplete="off" data-1p-ignore value="${text(e.name||'')}"></label>
      <label>E-Mail-Adresse<input name="mail" type="email" required data-grenze="254" autocomplete="off" data-1p-ignore value="${text(e.mail||'')}"></label>
      <label>Eingegangen am<input name="eingang" type="date" required max="${heute()}" value="${text(e.eingang||heute())}"></label>
      <label>Bewerbungstext<textarea name="inhalt" rows="9" required data-grenze="20000">${text(e.inhalt||'')}</textarea></label>
      <p role="alert" id="bewerbungsmeldung"></p>
      <div class="aktionen">${senden('eingang','Bewerbung eintragen','primaer')}</div>`,absenden)
  }

  function schritte(b) {
    const oeffnen=senden('oeffnen','Entscheidung wieder öffnen')
    const schreiben=b.direkt?'Antworten auf die E-Mail und über den Link erscheinen im Verlauf.':'Antworten über den Link erscheinen im Verlauf. Direkte E-Mail-Antworten gehen an Christian.'
    if (b.zustand==='eingegangen') return `<p>Damit setzt du die Bewerbung intern auf „In Prüfung“. Es wird keine E-Mail verschickt.</p>
      <div class="aktionen">${senden('pruefung','Prüfung beginnen','primaer')}</div>`
    const entwurf=entwuerfe.get(schluessel(b.id))||{}
    const offen=['pruefung','rueckfrage'].includes(b.zustand)
    const art=entwurf.art||(offen?'frage':'nachricht')
    const mail=`<section class="bewerbungspost">
      <h2>E-Mail an ${text(b.name)}</h2>
      <p class="leise">${text(b.mail)} · ${schreiben}</p>
      <label>Nachrichtentyp<select name="art">${Object.entries(offen?{frage:'Rückfrage',nachricht:'Nachricht',absage:'Absage'}:{nachricht:'Nachricht'}).map(([id,name])=>`<option value="${id}" ${art===id?'selected':''}>${name}</option>`).join('')}</select></label>
      <label>Dein Text<textarea name="nachricht" data-grenze="20000" rows="4" placeholder="Anrede und Gruß ergänzt MITTE.">${text(entwurf.nachricht||'')}</textarea></label>
      <small id="folge"></small>
      <div class="aktionen"><button type="button" class="sekundaer" id="briefvorschau">E-Mail ansehen</button>${senden('senden','E-Mail senden','primaer')}</div>
    </section>`
    if (offen) {
      const antwort=b.zustand==='rueckfrage'
      return `${mail}<aside class="bewerbungspost"><h2>Interne Entscheidung</h2><p class="leise">Diese Schritte lösen keine E-Mail aus. Nach der Zusage kannst du die Einladung separat versenden.</p>
        <label>${antwort?'Antwort':'Rückfrage'} oder interne Begründung<textarea name="notiz" aria-describedby="bewerbungsmeldung" rows="3" data-grenze="5000">${text(entwuerfe.get(schluessel(b.id))?.notiz||'')}</textarea></label>
        <div class="aktionen">${antwort?senden('antwort','Antwort vermerken'):senden('rueckfrage','Rückfrage vermerken')}
          ${senden('absage','Absage vermerken')}${senden('zusage','Zusage vermerken')}</div></aside>`
    }
    if (b.zustand==='abgesagt') return `<p>${b.verlauf.findLast(v=>['absage','post-absage'].includes(v.aktion))?.aktion==='post-absage'?'Die Absage wurde per E-Mail verschickt.':'Die Absage ist intern vermerkt. Es wurde keine E-Mail verschickt.'}</p>
      <div class="aktionen">${oeffnen}</div>${mail}`
    if (b.beigetreten) return '<p>Die Person ist beigetreten.</p>'
    return `<p>${b.eingeladen?'Die Einladung wurde verschickt. Du kannst sie erneut senden.':'Erst mit dem Versand gibst du die Registrierung frei. Danach steht die Entscheidung fest.'}</p>
      <aside class="bewerbungspost">
        <strong>Einladung per E-Mail an ${text(b.mail)}</strong>
        <p>Die MITTE-Mail enthält den Registrierungslink. Deine Notizen bleiben intern.</p>
        <p class="leise">${b.direkt?'Direkte E-Mail-Antworten erscheinen im Verlauf.':'Antworten gehen an christian@mitte.de und erscheinen hier nicht automatisch.'}</p>
        <a class="quelle" href="/api/einladung" target="_blank" rel="noopener">Vorschau der E-Mail</a>
      </aside>
      <div class="aktionen">${b.eingeladen?'':oeffnen}${senden('einladung',b.eingeladen?'Einladung erneut senden':'Einladung senden',b.eingeladen?'sekundaer':'primaer')}</div>${mail}`
  }

  function vorschlag(b) {
    const e=b.entwurf
    if (!e) return ''
    const art={frage:'Rückfrage',zusage:'Zusage',absage:'Absage'}[e.art]
    const folge={frage:'Der Stand wechselt zu „Rückfrage offen“.',zusage:'Du sagst zu. Die Einladung zur Registrierung verschickst du separat.',
      absage:'Du sagst ab. Die Bewerbung wird geschlossen.'}[e.art]
    return `<section class="bewerbungspost ki-entwurf">
      <h2>${art} prüfen</h2>
      <p class="leise">Entwurf von ${text(e.app)} · gültig bis ${new Date(e.bis).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})} Uhr</p>
      <strong>An ${text(b.name)} · ${text(b.mail)}</strong>
      <p class="brieftext">Hallo ${text(b.name)},\n\n${text(e.nachricht)}\n\nViele Grüße vom MITTE-Team</p>
      <small>MITTE ergänzt einen persönlichen Antwortlink. ${folge}</small>
      <div class="aktionen">
        <button type="button" class="primaer" data-entwurf="bestaetigen">${art} bestätigen und senden</button>
        <button type="button" class="sekundaer" data-entwurf="verwerfen">Entwurf verwerfen</button>
      </div></section>`
  }

  function einzeln(b) {
    return kontoinhalt(b.name,`
      ${b.profil?.foto?`<img class="bewerbungsfoto" src="data:image/jpeg;base64,${text(b.profil.foto)}" alt="">`:''}
      <dl class="profilangaben">
        ${[['linkedin','LinkedIn'],['x','X']].map(([key,titel])=>b.profil?.[key]?`<div><dt>${titel}</dt><dd><a class="quelle" target="_blank" rel="noopener noreferrer" href="${text(b.profil[key])}">${text(b.profil[key])}</a></dd></div>`:'').join('')}
        <div><dt>Stand</dt><dd>${stand(b)}</dd></div>
        <div><dt>E-Mail-Adresse</dt><dd>${text(b.mail)}</dd></div>
        <div><dt>Eingegangen am</dt><dd>${tag(b.eingang)}</dd></div>
        <div><dt>Bewerbungstext</dt><dd>${text(b.inhalt)}</dd></div>
      </dl>
      ${vorschlag(b)}
      <section class="bewerbungsschritt"><h2>Nächster Schritt</h2>${schritte(b)}
        <p role="alert" id="bewerbungsmeldung"></p></section>
      <div class="verteilt zeile"><h2>Verlauf</h2><button class="quelle" type="button" id="verlauf-aktualisieren">Aktualisieren</button></div>
      <ol class="bewerbungsverlauf">${b.verlauf.map(v=>`<li>
        <strong>${verlaufstexte[v.aktion]||text(v.aktion)}</strong>
        <small>${text(v.person)} ${punkt} <time datetime="${v.zeit}">${new Date(v.zeit).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'})}</time></small>
        ${v.notiz?`<p>${text(v.notiz)}</p>`:''}</li>`).join('')}</ol>
      <details><summary class="leise">Bewerbung löschen</summary>
        <p>Text, Kontaktdaten und Verlauf werden gelöscht. In den Tagessicherungen bleiben sie noch rund 31 Tage. ${b.eingeladen?'Die Einladung bleibt gültig.':''}</p>
        ${senden('loeschen','Endgültig löschen')}</details>`,absenden)
  }

  async function laden(nummer='') {
    const lauf=++anfrage, key=schluessel(nummer), pfad=location.pathname
    let wert
    try {
      const antwort=await fetch('/api/bewerbungen'+(nummer?'?id='+encodeURIComponent(nummer):''),{headers:{'X-Mitte-Profil':String(profil().id)}})
      if (lauf!==anfrage) return
      if (antwort.status===401) return zurStartseite()
      if (antwort.ok) wert=await antwort.json()
      else if ([400,404].includes(antwort.status)) wert={fehler:'Diese Bewerbung gibt es nicht mehr.'}
      else if (antwort.status===403) wert={fehler:'Nur die Verwaltung kann Bewerbungen sehen.'}
      else throw new Error()
    } catch {
      // Schon geladene Angaben bleiben stehen, wenn die Verbindung kurz fehlt.
      if (geladen.get(key)) return
      wert={fehler:'Die Bewerbungen konnten nicht geladen werden. Bitte lade die Seite neu.'}
    }
    if (lauf!==anfrage || JSON.stringify(geladen.get(key))===JSON.stringify(wert)) return
    geladen.set(key,wert)
    if (location.pathname===pfad) zeichnen()
  }

  function fehlertext(status,aktion) {
    if (status===400) return 'Bitte überprüfe deine Angaben.'
    if (['bestaetigen','verwerfen'].includes(aktion) && [403,409].includes(status)) return 'Der Entwurf oder die Freigabe ist nicht mehr aktuell. Prüfe den Verlauf und fordere bei Bedarf einen neuen Entwurf an.'
    if (status===403) return 'Nur die Verwaltung kann Bewerbungen bearbeiten.'
    if (status===404) return 'Diese Bewerbung gibt es nicht mehr.'
    if (status===422) return 'Diese Adresse ist für den Versand nicht freigegeben.'
    if (status===429) return 'Bitte warte etwas, bevor du die Einladung erneut sendest.'
    if (status===409) return {eingang:'Zu dieser Adresse gibt es schon eine offene Bewerbung.',
      einladung:'Zu dieser Adresse gibt es schon ein Konto oder der Stand hat sich geändert.',
      oeffnen:'Der Stand hat sich geändert oder zu dieser Adresse gibt es eine neuere offene Bewerbung.'}[aktion]||
      'Der Stand hat sich inzwischen geändert. Bitte prüfe ihn noch einmal.'
    if (['senden','bestaetigen'].includes(aktion)) return 'Der Versand konnte nicht bestätigt werden. Prüfe den Verlauf und versuche es erneut.'
    return aktion==='einladung'?'Die Einladung wurde nicht verschickt. Bitte versuche es später erneut.':'Das hat nicht geklappt. Bitte versuche es erneut.'
  }

  async function absenden(angaben) {
    if (laeuft) return
    const {aktion,...felder}=Object.fromEntries(angaben)
    const nummer=reiter, key=schluessel(nummer), pfad=location.pathname
    const melden=inhalt=>{ if (location.pathname===pfad && $('#bewerbungsmeldung')) $('#bewerbungsmeldung').textContent=inhalt }
    if (!aktion) return
    const vorschlag=['bestaetigen','verwerfen'].includes(aktion)
    if (aktion==='bestaetigen' && (felder.nachricht?.trim() || felder.notiz?.trim())) return melden('Sichere zuerst deine eigenen Eingaben. Sie werden nicht mitgesendet.')
    if (aktion==='senden' && !felder.nachricht.trim()) return melden('Schreibe zuerst deine Nachricht.')
    if (aktion==='senden' && felder.notiz?.trim()) return melden('Bitte sichere oder entferne zuerst die interne Notiz. Sie wird nie mitgesendet.')
    if (!vorschlag && aktion!=='senden' && aktion!=='loeschen' && felder.nachricht?.trim()) return melden('Bitte sende oder entferne zuerst deinen E-Mail-Entwurf.')
    if (['rueckfrage','antwort'].includes(aktion) && !felder.notiz.trim()) {
      $('#konto-formular [name=notiz]').focus()
      return melden(aktion==='antwort'?'Bitte trage die Antwort ein.':'Bitte trage die Rückfrage ein.')
    }
    const befehl=aktion==='senden'?auftrag(key,felder):aktion==='eingang'?{aktion,...felder}:{aktion,id:Number(nummer),
      ...(vorschlag?{entwurf:felder.entwurf}:{}),
      ...(['rueckfrage','antwort','zusage','absage'].includes(aktion)?{notiz:felder.notiz}:{})}
    const sperren=an=>{ if (location.pathname===pfad) document.querySelectorAll('#konto-formular :is(button,input,textarea,select)').forEach(k=>k.disabled=an) }
    laeuft=true
    sperren(true)
    melden('')
    let status=0, ergebnis
    try {
      const antwort=await fetch('/api/bewerbungen',{method:'PUT',headers:{'Content-Type':'application/json','X-Mitte-Profil':String(profil().id)},
        body:JSON.stringify(befehl)})
      status=antwort.status
      if (antwort.ok) ergebnis=await antwort.json()
    } catch { ergebnis=null } finally { laeuft=false }
    if (status===401) return zurStartseite()
    const hier=location.pathname===pfad
    if (!ergebnis) {
      if (hier && nummer!=='neu') await laden(nummer)
      sperren(false)
      return melden(fehlertext(status,aktion))
    }
    if (aktion!=='verwerfen') entwuerfe.delete(key)
    if (aktion==='loeschen') geladen.delete(key)
    if (!hier) return
    if (aktion==='loeschen') {
      geladen.delete(schluessel())
      hinweis('Bewerbung gelöscht.')
      return ersetzeSeite(basis)
    }
    if (aktion==='eingang') return ersetzeSeite(basis+'/'+ergebnis.id)
    await laden(nummer)
    sperren(false)
  }

  function auftrag(key,f) {
    const b=geladen.get(key)
    const e=entwuerfe.get(key)||{}
    const referenz=e.referenz??=crypto.randomUUID()
    return {aktion:'senden',id:b.id,art:f.art,nachricht:f.nachricht,stand:e.stand??b.verlauf.length,referenz}
  }
  function nachher() {
    if (!verfuegbar()) return
    const form=$('#konto-formular'), key=schluessel(reiter)
    for (const taste of form?.querySelectorAll('[data-entwurf]')||[]) {
      const entwurf=geladen.get(key).entwurf.id
      taste.onclick=()=>{
        const angaben=new FormData(form)
        angaben.set('aktion',taste.dataset.entwurf)
        angaben.set('entwurf',entwurf)
        void absenden(angaben)
      }
    }
    if (form) form.oninput=()=>{
      $('#bewerbungsmeldung').textContent=''
      const f=Object.fromEntries(new FormData(form))
      f.stand=geladen.get(key)?.verlauf?.length
      entwuerfe.set(key,f)
      folge()
    }
    function folge() {
      if (!form?.elements.art) return
      const absage=form.elements.art.value==='absage'
      $('#folge').textContent=absage?'Mit dem Versand wird die Bewerbung als abgesagt markiert.':
        form.elements.art.value==='frage'?'Mit dem Versand wird die Bewerbung auf „Rückfrage offen“ gesetzt.':'Der Status bleibt unverändert.'
      form.querySelector('[value=senden]').textContent=absage?'Absage senden':'E-Mail senden'
    }
    folge()
    if ($('#briefvorschau')) $('#briefvorschau').onclick=()=>{
      if (!form.elements.nachricht.value.trim()) return form.elements.nachricht.focus()
      const v=document.createElement('form')
      v.method='post'
      v.action='/api/bewerbungen/vorschau'
      v.target='_blank'
      v.rel='noopener'
      for (const [name,value] of Object.entries({profil:profil().id,inhalt:JSON.stringify(auftrag(key,Object.fromEntries(new FormData(form))))})) {
        const input=document.createElement('input')
        Object.assign(input,{type:'hidden',name,value})
        v.append(input)
      }
      document.body.append(v)
      v.submit()
      v.remove()
    }
    if ($('#verlauf-aktualisieren')) $('#verlauf-aktualisieren').onclick=async e=>{
      const taste=e.currentTarget
      taste.disabled=true
      taste.textContent='Aktualisiere …'
      await laden(reiter)
      taste.disabled=false
      taste.textContent='Aktualisieren'
    }
    if (reiter!=='neu') void laden(reiter)
  }
  const hatEntwurf=()=>laeuft || entwuerfe.size>0
  return {hatEntwurf,seite,nachher,name,verfuegbar}
})()
