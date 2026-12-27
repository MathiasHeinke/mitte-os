// Aufgaben und Kommentare behalten ihren normalen Speicherweg. Nur eine
// bewusst geöffnete Fassung hat einen eigenen, versionsfesten Kommentarbereich.
globalThis.mitteVorschlaege=(()=>{
  let aktiv,fokus
  const notizen=new Map()
  const zeit=ms=>new Date(ms).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'})
  const knopf=(k,label,stil='weiter')=>`<button type="button" class="${stil}" data-vorschlag="${k}">${label}</button>`
  function speichern(name,wert) {
    const url=URL.createObjectURL(new Blob([wert],{type:'application/octet-stream'}))
    const link=document.createElement('a')
    link.href=url
    link.download=name
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  function bereich(id,ich) {
    const feld=document.createElement('section')
    feld.className='vorschlaege'
    feld.setAttribute('aria-label','Vorschläge')
    feld.hidden=true
    const schluessel=ich+':'+id
    const finde=sel=>feld.querySelector(sel)
    const da=()=>feld.isConnected && aktiv?.feld===feld
    const fremd=()=>!da() || profil().id!==ich
    const link=commit=>location.origin+'/os/aufgabe/'+id+(commit?'?fassung='+commit:'')
    const anfrage=async(aktion,mehr={})=>{
      if(fremd()) throw Error('Bitte öffne die Aufgabe erneut.')
      const r=await fetch('/api/vorschlaege',{method:'POST',redirect:'error',
        headers:{'Content-Type':'application/json','X-Mitte-Profil':String(ich)},
        body:JSON.stringify({id,aktion,...mehr})}).catch(()=>null)
      if(!r) throw Error('Verbindung unterbrochen. Versuche es erneut.')
      if(!r.ok) {
        const meldung=r.headers.get('content-type')?.startsWith('text/plain')?(await r.text()).slice(0,230):''
        throw Object.assign(Error(meldung||'Der Vorschlag ist gerade nicht verfügbar.'),{status:r.status})
      }
      return r.json()
    }
    let info,detail,timer,laeuft=false,nr=0,wartet=false,letzterLink
    const meta=c=>info.fassungen.find(f=>f.commit===c)
    const kopf=f=>info.fassungen.findLast(x=>x.zweig===f.zweig)
    const name=f=>f.titel+' · Fassung '+f.nummer
    const empfang=()=>info.mitglieder.map(k=>k.name).join(', ')
    const neu=()=>({stand:info.stand,vorgang:neuId()})
    function nachricht(t) {
      const status=finde('.v-meldung')
      if(status) {
        status.textContent=t
        if(wartet) status.insertAdjacentHTML('beforeend',' '+knopf('aktuell','Aktualisieren'))
      } else hinweis(t)
    }
    function wahl(w) {
      const f=meta(w.commit)
      return `<div class="v-auswahl"><strong>${f.aktuell?'Ausgewählt':'Frühere Auswahl'}</strong>
        <small>${text(w.wer.name)} · ${zeit(w.zeit)} · nicht automatisch eingebaut</small>
        <p>${text(w.grund)}</p></div>`
    }
    function zeile(f,entscheidung) {
      const hinweis=f.kommentare?knopf('kommentare:'+f.commit,f.kommentare+' '+(f.kommentare===1?'Kommentar':'Kommentare'),'v-anzahl'):''
      return `<div class="v-eintrag">
          ${bild(f.autor.name)}
          <div class="v-person">
          ${knopf('lesen:'+f.commit,`<strong>${text(f.titel)}</strong>
            <small>${text(f.autor.name)} · Fassung ${f.nummer}${!f.aktuell?' · älterer Stand':''}</small>`,'v-titel')}
          ${hinweis}</div>
          ${knopf('lesen:'+f.commit,f.code&&f.passend?'Ausprobieren':'Ansehen','sekundaer')}</div>
          ${entscheidung?wahl(entscheidung):''}`
    }
    function liste() {
      const aktuell=info.fassungen.filter(f=>kopf(f)===f).reverse()
      const auswahl=info.auswahl.at(-1),gewaehlt=auswahl&&meta(auswahl.commit)
      const reihenfolge=gewaehlt?[gewaehlt,...aktuell.filter(f=>f!==gewaehlt)]:aktuell
      return `<div class="v-oben"><h2>Vorschläge${aktuell.length?' <span>'+aktuell.length+'</span>':''}</h2>
        <div class="v-aktionen">${info.leitung?knopf('einladen',icon('plus',15)+' Einladen'):''}
        ${knopf('neu','Vorschlag machen','primaer')}</div></div>
        ${reihenfolge.map(f=>zeile(f,f===gewaehlt?auswahl:null)).join('')}
        <div class="v-werkzeuge">${info.mitglieder.length>1?`<details><summary>Beteiligte · ${info.mitglieder.length}</summary>
          ${info.mitglieder.map(m=>`<div class="v-eintrag">${bild(m.name)}<span>${text(m.name)}</span>
            ${info.leitung&&m.id!==ich?knopf('entfernen:'+m.id,'Zugang beenden'):''}</div>`).join('')}
          </details>${knopf('link','Aufgabenlink kopieren')}`:''}
          ${info.auswahl.length>1?`<details><summary>Frühere Entscheidungen</summary>${info.auswahl.slice(0,-1).reverse().map(w=>
            `<p>${knopf('lesen:'+w.commit,text(name(meta(w.commit))))} · ${text(w.wer.name)}, ${zeit(w.zeit)}<br>${text(w.grund)}</p>`).join('')}</details>`:''}
          ${aktuell.length?`<details><summary>Export</summary>${knopf('git','Git-Paket laden')}</details>`:''}</div>`
    }

    function bilder(f) {
      if(!f.patch) return ''
      if(f.basis!==info.basis) return '<p>Der Code hat sich geändert. Die frühere Fassung steht im Git-Paket.</p>'
      return `<div class="v-probe"><div class="v-optionen">
        ${f.ansicht==='menue'?'<label><input type="checkbox" name="lang">Langer Name</label><label><input type="checkbox" name="initialen">Ohne Foto</label>':''}
        <label><input type="checkbox" name="handy">Handy</label>
        <select name="vergleich" aria-label="Vergleichen mit">
          <option value="">Vergleichen mit …</option><option value="bisher">Bisher</option>${info.fassungen.filter(x=>x.code && x.commit!==f.commit && x.ansicht===f.ansicht && x.passend)
          .map(x=>`<option value="${x.commit}">${text(name(x))}</option>`).join('')}</select>
        </div><div class="v-bilder"></div>
        <small>Beispieldaten. ${f.ansicht==='menue'?'Klicke zum Öffnen und Schließen auf den Namen. ':''}Keine Verbindung zum echten Konto.</small></div>`
    }
    function bildwechsel() {
      const z=finde('.v-bilder')
      if(!z) return
      const verglichen=finde('[name=vergleich]').value
      const v=detail
      const optionen=['lang','initialen'].filter(k=>finde('[name='+k+']')?.checked).map(k=>'&'+k+'=1').join('')
      const rahmen=(f,bisher=false)=>{
        const titel=bisher?'Bisher':name(f)
        const src='/api/vorschau/'+id+'/'+f.commit+'?konto='+ich+optionen+(bisher?'&bisher=1':'')
        return `<div>${verglichen?`<strong>${text(titel)}</strong>`:''}<div class="v-rahmen"><span role="status">Vorschau wird geladen …</span><iframe title="${text(titel)}" referrerpolicy="no-referrer" sandbox="" src="${text(src)}"></iframe></div></div>`
      }
      z.classList.toggle('v-schmal',finde('[name=handy]').checked)
      z.innerHTML=(verglichen?verglichen==='bisher'?rahmen(v,true):rahmen(meta(verglichen)):'')+rahmen(v)
      for(const frame of z.querySelectorAll('iframe')) frame.onload=()=>{frame.previousElementSibling.hidden=true}
    }
    const antworten=f=>f.kommentare.map(k=>`<article><strong>${text(k.wer.name)}</strong> <small>${zeit(k.zeit)}</small>
        <p>${text(k.inhalt)}</p></article>`).join('')
    const notiz=c=>schluessel+':'+c
    function einzel(f) {
      const spitze=kopf(f)===meta(f.commit)
      const eigen=f.autor.id===ich && spitze
      const passend=f.basis===info.basis
      const vor=meta(f.von)
      const marke=info.auswahl.at(-1)?.commit===f.commit
      return `<div class="v-oben">
        ${knopf('liste',icon('rechts',14)+' Alle Vorschläge')}
        ${info.fassungen.length>1?`<select name="fassung" aria-label="Vorschlag und Fassung">${[...info.fassungen].reverse().map(g=>`<option value="${g.commit}" ${g.commit===f.commit?'selected':''}>${text(name(g))}</option>`).join('')}</select>`:''}</div>
        <h2 tabindex="-1" class="v-detailtitel">${text(f.titel)}</h2>
        <small>${text(f.autor.name)} · Fassung ${f.nummer} · ${zeit(f.zeit)}</small>
        ${vor?knopf('lesen:'+f.von,'Aufbauend auf „'+text(name(vor))+'“'):''}
        ${f.aktuell && spitze?'':`<p class="v-hinweis">Früherer Stand · ${text(f.aufgabentitel)}</p>`}
        <p>${text(f.inhalt)}</p>
        ${bilder(f)}
        <div class="v-aktionen">${passend&&!eigen?knopf('variante','Eigene Variante','sekundaer'):''}
          ${eigen&&passend?knopf('fortsetzen','Weiterbearbeiten','sekundaer'):''}
          ${info.leitung&&spitze&&f.aktuell&&!marke?knopf('auswaehlen','Auswählen','primaer'):''}</div>
        ${marke?wahl(info.auswahl.at(-1)):''}
        <details class="v-technik"><summary>Änderungen und Herkunft</summary>
          ${eigen&&passend?knopf('variante','Als eigene Variante abzweigen'):''}
          <p>Git-Commit <code>${text(f.commit)}</code><br>Vorgänger <code>${text(f.eltern)}</code></p>
          ${f.patch?`<pre tabindex="0">${text(f.patch)}</pre>${knopf('diff','Diff laden')}`:''}
          ${knopf('git','Git-Paket laden')} ${knopf('link','Link zur Fassung kopieren')}</details>
        <h3>Kommentare zu „${text(f.titel)}“ · Fassung ${f.nummer}</h3>
        <div class="v-kommentare" aria-live="polite">${antworten(f)}</div>
        <form><textarea required maxlength="6000" rows="2" name="antwort" aria-label="Kommentar zur Fassung" placeholder="Diese Fassung kommentieren …">${text(notizen.get(notiz(f.commit))||'')}</textarea>
          <div class="v-oben"><small>Für ${text(empfang())} und später Eingeladene</small><button type="submit" class="primaer">Kommentieren</button></div>
        </form>`
    }

    function zeichnen(ziel) {
      feld.hidden=false
      feld.classList.toggle('v-offen',!!detail)
      feld.innerHTML=`<div class="v-meldung" role="status"></div>${detail?einzel(detail):liste()}`
      auswahlGestalten(feld.querySelectorAll('select'))
      bildwechsel()
      if(ziel) {
        const el=ziel==='h2'&&finde('[name=fassung]')?finde('[name=fassung]'):finde(ziel)
        el?.focus({preventScroll:true})
        feld.scrollIntoView({block:'start'})
      }
    }
    function sperren() {
      for(const key of notizen.keys()) if(key.startsWith(schluessel+':')) notizen.delete(key)
      document.querySelector('.vorschlagsdialog')?.close()
      feld.hidden=true
      feld.replaceChildren()
      feld.classList.remove('v-offen')
      info=detail=null
    }
    function aktualisieren() {
      clearTimeout(timer)
      if(!da()) return
      timer=setTimeout(async()=>{
        if(!document.hidden && !laeuft) await laden()
        aktualisieren()
      },info?4500:16000)
    }
    async function laden(ziel,erzwingen=false,commit=detail?.commit) {
      const token=++nr
      let stand
      try {
        stand=await anfrage('einstieg')
        if(!da() || token!==nr) return
        if(stand.zugriff===false) return sperren()
        const neu=JSON.stringify(stand)!==JSON.stringify(info)
        if(!erzwingen && !neu) return
        if(detail && !erzwingen) {
          const vorher=meta(detail.commit)
          const aktuell=stand.fassungen.find(f=>f.commit===detail.commit)
          if(aktuell?.kommentare!==vorher?.kommentare) {
            const f=await anfrage('fassung',{commit:detail.commit})
            if(!da()||token!==nr) return
            detail=f
            if(vorher) vorher.kommentare=f.kommentare.length
            finde('.v-kommentare').innerHTML=antworten(f)
          }
          // Eine offene Probe, die Texteingabe und der Fokus gehören der Person.
          // Bei neuen Entscheidungen nicht still auf einen anderen Stand springen.
          if(info.stand!==stand.stand || info.fassungen.length!==stand.fassungen.length ||
             info.auswahl.length!==stand.auswahl.length) {
            const vorher=wartet
            wartet=info.stand!==stand.stand?'empfang':'inhalt'
            if(vorher!==wartet) nachricht(wartet==='empfang'?'Aufgabe oder Beteiligte geändert.':'Neuer Stand verfügbar.')
          }
          return
        }
        const f=commit?await anfrage('fassung',{commit}):null
        if(!da() || token!==nr) return
        info=stand
        detail=f
        wartet=false
        zeichnen(ziel)
        const c=new URLSearchParams(location.search).get('fassung')
        if(!erzwingen && c && c!==letzterLink && meta(c)) {letzterLink=c;await oeffnen(c)}
        return true
      } catch(e) {
        if(!da()||token!==nr) return
        if([401,403,404].includes(e.status)) return sperren()
        if(info) {
          nachricht(e.message)
          if(!wartet) finde('.v-meldung')?.insertAdjacentHTML('beforeend',' '+knopf('aktuell','Aktualisieren'))
        } else if(da()) {
          feld.hidden=false
          feld.innerHTML='<div class="v-meldung" role="status">Vorschläge konnten nicht geladen werden. '+knopf('aktuell','Erneut versuchen')+'</div>'
        }
      }
    }
    async function oeffnen(commit) {
      const token=++nr
      const f=await anfrage('fassung',{commit})
      if(!da()||token!==nr) return
      detail=f
      zeichnen('h2')
    }
    async function nachSpeichern(commit,wortlaut) {
      laeuft=true
      try {
        const ziel=commit?'h2':wortlaut?'[data-vorschlag="einladen"]':'.v-eintrag .v-titel'
        if(!await laden(ziel,true,commit)) return
        if(wortlaut) nachricht(wortlaut)
      } catch(e) {nachricht(e.message)}
      finally {laeuft=false}
    }
    function formular(art,ki) {
      const f=ki?(ki.gitVon?meta(ki.gitVon):null):detail
      if(ki?.gitVon && !f) return nachricht('Bitte lade zuerst die Vorschläge neu.')
      if(ki?.weiter && (f?.autor.id!==ich || kopf(f)!==f)) return nachricht('Inzwischen gibt es eine neue Fassung. Bitte vergleiche zuerst die Änderungen.')
      const eigen=art==='fortsetzen'||ki?.weiter
      const key=notiz((ki?.kennung||art)+':'+(f?.commit||''))
      const entwurf=notizen.get(key)||{titel:eigen?f.titel:ki?info.titel.slice(0,120):'',inhalt:eigen&&!ki?f.inhalt:''}
      notizen.set(key,entwurf)
      const bezug={...neu(),von:f?.commit,zweig:eigen?f?.zweig:undefined}
      const anweisung=`Lies die MITTE-Aufgabe ${id} mit vorschlaege_lesen. ${f?'Lies auch fassung_lesen für '+f.commit+'. ':''}${eigen?'Bearbeite meinen Vorschlag '+f.zweig+' weiter.':'Erstelle einen eigenen Vorschlag.'} Zeige mir vor dem Teilen die Änderung und alle Empfänger. Teile nur nach meiner Bestätigung mit vorschlag_einreichen. Keine Chatverläufe oder Zugangsdaten.`
      const empfaenger=empfang()
      vorschlagsdialoge.entwurf({titel:ki?'Entwurf teilen':eigen?'Weiterbearbeiten':f?'Eigene Variante':'Vorschlag machen',
        vorlage:f,entwurf:ki,empfang:empfaenger,ki:entwurf,auftrag:anweisung,
        lokal:globalThis.werkbank?.bereit?.()?(wunsch,aktion)=>
          globalThis.werkbank.beginnen({von:f?.commit,weiter:eigen,wunsch,aktion}):null,
        senden:async felder=>{
          if(ki && !ki.aktuell()) throw Error('Dein Entwurf hat sich geändert. Bitte öffne ihn erneut.')
          const live=info?.stand===bezug.stand
          if(!live) throw Object.assign(Error('Der Empfängerkreis oder die Aufgabe hat sich geändert.'),{status:409})
          const {titel,inhalt,patch}=felder
          const ergebnis=ki?
            await ki.abgeben({stand:bezug.stand,vorgang:bezug.vorgang,titel,inhalt}):
            await anfrage('einreichen',{...bezug,titel,inhalt,
              ...(patch?{patch:patch.endsWith('\n')?patch:patch+'\n',gegen:'ausgang'}:{})})
          notizen.delete(key)
          return ()=>{
            if(ki) globalThis.werkbank.schliessen()
            void nachSpeichern(ergebnis.commit,'Vorschlag geteilt.')
          }
        }})
    }
    async function handeln(aktion,wert) {
      if(wartet && ['neu','fortsetzen','variante','auswaehlen'].includes(aktion)) {
        if(!await laden(null,true)) return
        if(aktion==='fortsetzen' && !detail?.kopf) return nachricht('Es gibt bereits eine neuere Fassung.')
        if(aktion==='auswaehlen' && !detail?.aktuell) return nachricht('Bitte wähle eine aktuelle Fassung.')
      }
      if(aktion==='neu'||aktion==='fortsetzen'||aktion==='variante') return formular(aktion)
      if(aktion==='kommentare') {
        await oeffnen(wert)
        finde('[name=antwort]')?.focus()
        return
      }
      if(aktion==='lesen') {
        if(wartet) await laden(null,true)
        if(info && meta(wert)) return oeffnen(wert)
        return
      }
      if(aktion==='liste') {
        const c=detail?.commit
        return laden(c?'[data-vorschlag="lesen:'+kopf(meta(c)).commit+'"]':'[data-vorschlag="neu"]',true,null)
      }
      if(aktion==='aktuell') return laden(detail?'h2':'[data-vorschlag="neu"]',true)
      if(aktion==='git') {
        const {paket}=await anfrage('paket')
        speichern('mitte-'+id+'.bundle',Uint8Array.from(atob(paket),c=>c.charCodeAt(0)))
      }
      if(aktion==='diff') speichern('mitte-'+detail.commit.slice(0,10)+'.patch',detail.patch)
      if(aktion==='link') {
        try {await navigator.clipboard.writeText(link(detail?.commit));nachricht('Link kopiert.')}
        catch {nachricht(link(detail?.commit))}
      }
      const z=neu()
      if(aktion==='einladen') vorschlagsdialoge.einladen(info,daten.konten,async mitglied=>{
        await anfrage('einladen',{...z,mitglied})
        return ()=>void nachSpeichern(null,'Zugang erteilt. Der Link ist nur für Beteiligte.')
      })
      if(aktion==='entfernen') vorschlagsdialoge.entfernen(info.mitglieder.find(m=>m.id===Number(wert)),async()=>{
        await anfrage('entfernen',{...z,mitglied:Number(wert)})
        return ()=>void nachSpeichern(null,'Zugang beendet.')
      })
      if(aktion==='auswaehlen') {
        const f=detail,entscheidung=info.auswahl.length
        const key=notiz('wahl:'+f.commit)
        vorschlagsdialoge.auswahl(f,notizen.get(key)||'',wert=>notizen.set(key,wert),async grund=>{
          await anfrage('auswaehlen',{...z,commit:f.commit,grund,entscheidung})
          notizen.delete(key)
          return ()=>void nachSpeichern(null,'')
        })
      }
    }
    async function aktion(k,wert) {
      if(laeuft || (!info && k!=='aktuell')) return
      laeuft=true;nr++
      try {await handeln(k,wert)}
      catch(e) {if(e.status===403) sperren();else nachricht(e.message)}
      finally {laeuft=false}
    }
    feld.addEventListener('click',e=>{
      const taste=e.target.closest('[data-vorschlag]')
      if(taste) {
        e.preventDefault()
        e.stopPropagation()
        void aktion(...taste.dataset.vorschlag.split(':'))
      }
    })
    feld.addEventListener('change',e=>{
      if(e.target.name==='fassung') void aktion('lesen',e.target.value)
      if(['vergleich','lang','initialen'].includes(e.target.name)) bildwechsel()
      if(e.target.name==='handy') finde('.v-bilder').classList.toggle('v-schmal',e.target.checked)
    })
    feld.addEventListener('input',e=>{
      if(e.target.name==='antwort' && detail) {
        notizen.set(notiz(detail.commit),e.target.value)
        delete e.target.form.dataset.vorgang
      }
    })
    feld.addEventListener('submit',async e=>{
      e.preventDefault();e.stopPropagation()
      if(laeuft || !detail) return
      if(wartet==='empfang') {
        if(await laden('[name=antwort]',true))
          nachricht('Stand aktualisiert. Prüfe deine Rückmeldung vor dem Senden.')
        return
      }
      laeuft=true;nr++
      const form=e.target,c=detail.commit,b=form.querySelector('button')
      const inhalt=form.elements.antwort.value.trim()
      if(!inhalt) {laeuft=false;return}
      b.disabled=true
      try {
        const versuch=form.dataset.vorgang||neuId()
        form.dataset.vorgang=versuch
        await anfrage('kommentieren',{...neu(),vorgang:versuch,commit:c,inhalt})
        if(fremd()) return
        if(form.elements.antwort.value.trim()===inhalt) {notizen.delete(notiz(c));form.reset();form.elements.antwort.value=''}
        delete form.dataset.vorgang
        const gelesen=await anfrage('fassung',{commit:c})
        if(fremd() || detail?.commit!==c) return
        detail=gelesen
        meta(c).kommentare=gelesen.kommentare.length
        finde('.v-kommentare').innerHTML=antworten(detail)
        nachricht('Kommentar gespeichert.')
      } catch(fehler) {if(fehler.status===403) sperren();else nachricht(fehler.message)}
      finally {b.disabled=false;laeuft=false}
    })
    return {schluessel,feld,aktualisieren:()=>laden(detail?'h2':'[data-vorschlag="neu"]',true),start(){void laden();aktualisieren()},
      ende(){nr++;clearTimeout(timer);document.querySelector('.vorschlagsdialog')?.close()},
      async teilen(entwurf){
        if(!info) return hinweis('Bitte zuerst die Aufgabe öffnen.')
        if(wartet && !await laden(null,true)) return
        if(info && da()) formular('teilen',entwurf)
      }}
  }
  return {
    merken(){fokus=aktiv?.feld.contains(document.activeElement)?document.activeElement:null},
    zeigen(seite,id,reiter,ich) {
      const platz=seite==='aufgabe' && reiter!=='bearbeiten' && ich && id && id!=='neu' && $('#seite > .austausch')
      if(!platz || aktiv?.schluessel!==ich+':'+id) {aktiv?.ende();aktiv=null}
      if(!platz) return
      const neu=!aktiv
      aktiv??=bereich(id,ich)
      platz.before(aktiv.feld)
      if(neu) aktiv.start()
      else if(fokus?.isConnected) fokus.focus({preventScroll:true})
      fokus=null
    },
    aktualisieren(){void aktiv?.aktualisieren()},
    teilen(e){aktiv?.teilen(e)}
  }
})()
