// Nur der lokale KI-Start lädt dieses Modul. Ein offener Abschnitt bleibt
// beim Abgleich der Aufgabe erhalten; kein eigener Arbeitsbereich im Menü.
globalThis.werkbank=(()=>{
  let aktiv,position
  const notizen=new Map()
  const schalter=(id,titel,stil='weiter',zusatz='')=>
    `<button type="button" class="${stil}" data-ki="${id}" ${zusatz}>${titel}</button>`
  const option=(wert,titel,gewaehlt,gesperrt=false)=>
    `<option value="${text(wert)}" ${gewaehlt?'selected':''} ${gesperrt?'disabled':''}>${text(titel)}</option>`
  const wann=zeit=>new Date(zeit).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
  const schutz=`<small>Nur auf diesem Rechner. Keine Änderung an der App oder auf GitHub.</small>`

  function abschnitt(seite,id,profil,ich,labor,schluessel) {
    const aufgabe=seite==='aufgabe'
    const wurzel=document.createElement('section')
    wurzel.className='werkbank'
    wurzel.setAttribute('aria-label','KI-Unterstützung')
    let offen=false,art=aufgabe?'entwurf':'frage',s,modelle,fehler='',meldung='',versand
    let laedt=false,intervall,abfrage=0,bilder,bildId,archiv=false
    let schmal=matchMedia('(max-width: 580px)').matches,vorher=false,bearbeiten=false,details=false,fokus
    const da=()=>aktiv?.wurzel===wurzel && wurzel.isConnected
    const finden=sel=>wurzel.querySelector(sel)
    const feld=name=>finden('[name="'+name+'"]')
    const runde=aufgabe && globalThis.mitteRunde?.({schalter,option,ich,feld,wurzel,
      anfrage:(op,extra)=>anfrage({aktion:'parallel',op,id,...extra})})
    const name=()=>runde?.mitglied||ich
    const notiz=()=>{
      const key=schluessel+':'+art+':'+(runde?.platz||'')
      if(!notizen.has(key)) notizen.set(key,{wunsch:'',modell:'',kontrolle:'',ansicht:'',beitraege:false})
      return notizen.get(key)
    }
    const merken=()=>{
      const el=document.activeElement
      if(!wurzel.contains(el)) return
      const ziel=el.name?'[name="'+el.name+'"]':el.dataset.ki?'[data-ki="'+el.dataset.ki+'"]':null
      return {ziel,von:el.selectionStart,bis:el.selectionEnd}
    }
    function zurueck(p) {
      const el=p?.ziel && finden(p.ziel)
      if(!el) return
      el.focus({preventScroll:true})
      if(p.von!=null) el.setSelectionRange(p.von,p.bis)
    }
    function senden(aktion,mehr={}) {
      const git=aufgabe && !labor && !frage() && document.documentElement.hasAttribute('data-eigene-ki')
      const befehl={seite,id,art,aktion,version:s?.version,...git?{git:true}:{},...mehr}
      return anfrage(runde?.platz?{aktion:'parallel',op:'privat',id,platz:runde.platz,befehl}:befehl)
    }
    async function anfrage(daten) {
      const antwort=await fetch('/api/ki',{method:'POST',redirect:'error',
        headers:{'Content-Type':'application/json','X-Mitte-Profil':String(profil)},
        body:JSON.stringify(daten)}).catch(()=>null)
      if(!antwort) throw Error('Lokale Verbindung unterbrochen. Der Text bleibt hier erhalten.')
      if(antwort.status===401) throw Error('Sitzung beendet. Bitte die lokale App erneut öffnen.')
      const wert=await antwort.json().catch(()=>null)
      if(!antwort.ok || !wert) {
        const problem=Error(wert?.fehler||'Anfrage nicht möglich. Bitte erneut versuchen.')
        problem.status=antwort.status
        throw problem
      }
      return wert
    }
    const modell=id=>modelle?.find(m=>m.id===id)
    const frage=()=>art==='frage'
    const pruefen=()=>!frage() && s?.entwurf && !bearbeiten && !s.antwort && !s.pruefung &&
      (!runde?.platz||runde.info?.leitung&&runde.eigene(s))
    const typ=()=>pruefen()?'kontrolle':art
    function modelleFuer(art) {
      const familien=s?.entwurf?.familien??[modell(s?.entwurf?.modell)?.familie]
      return (modelle||[]).filter(m=>{
        if(runde?.platz) return art==='kontrolle'?!familien.includes(m.familie)&&m.id!=='apple':m.familie==='openai'||m.familie==='qwen'
        if(art==='frage') return true
        if(art==='entwurf') return m.id!=='apple'
        return !familien.includes(m.familie) && m.id!=='apple'
      })
    }
    function auswahl() {
      const kontrollieren=pruefen()
      const n=notiz(),schluessel=kontrollieren?'kontrolle':'modell'
      const liste=modelleFuer(typ())
      if(n[schluessel] && !liste.some(m=>m.id===n[schluessel])) n[schluessel]=''
      if(runde?.platz && !n[schluessel]) n[schluessel]=liste.find(m=>m.bereit && m.id===(kontrollieren?'neon':'astra'))?.id||
        liste.find(m=>m.bereit)?.id||''
      if(!n[schluessel] && (!kontrollieren || !s.eigen)) n[schluessel]=liste.find(m=>m.bereit && m.lokal)?.id||''
      const m=liste.find(m=>m.id===n[schluessel])
      const optionen=liste.map(e=>option(e.id,e.name+(e.lokal?' · lokal':runde?.platz&&e.familie==='openai'?' · mein Codex':' · '+e.art)+(!e.bereit?' (nicht verfügbar)':''),m===e,!e.bereit)).join('')
      return `<select aria-label="${kontrollieren?'Prüfmodell':'Modell'}" name="${schluessel}">
        ${!m?option('',kontrollieren?'Prüfmodell wählen':'Modell wählen',true,true):''}${optionen}</select>`
    }

    function antwort(a) {
      if(!a) return ''
      const titel={einwand:'Einwand',rueckfrage:'Rückfrage',antwort:'Antwort',geprueft:'Ohne Einwand geprüft',nacharbeit:'Nacharbeit nötig'}
      return `<div class="ki-antwort">${a.frage?`<p>${text(a.frage)}</p>`:''}<strong>${text(titel[a.art])}</strong> <span class="leise">· ${text(a.name)}</span>
        <p>${text(a.text)}</p>${a.pruefung?`<small>${text(a.pruefung)}</small>`:''}
        ${frage()?schalter('kopieren','Antwort kopieren'):''}</div>`
    }
    const wechseln=(k,t,an)=>schalter(k,t,'ki-wahl','aria-pressed="'+!!an+'"')
    function foto(e) {
      const quelle=(schmal?'schmal':'breit')+(vorher?'vorher':'nachher')
      if(!bilder || bildId!==e.kennung) return '<small role="status">Vorschau laden …</small>'
      const vergleich=vorher?'Vorher':'Nachher'
      return `<div class="ki-vergleich">
        <div class="ki-zeile"><div class="ki-paar" role="group" aria-label="Fassung">
          ${wechseln('vorher','Vorher',vorher)}${wechseln('nachher','Nachher',!vorher)}</div>
          <div class="ki-paar" role="group" aria-label="Breite">
          ${wechseln('breit','Desktop',!schmal)}${wechseln('schmal','Handy',schmal)}</div></div>
        <button type="button" class="ki-bild" data-ki="gross" aria-label="Vorschau vergrößern">
          <img alt="${vergleich}, ${schmal?'schmale':'breite'} Vorschau" src="data:image/png;base64,${bilder[quelle]}">
        </button>
        <small>${e.sichtbar.includes(schmal?'schmal':'breit')?'':'Kein sichtbarer Unterschied in dieser Ansicht. '}Bildprobe mit Beispieldaten · Zum Vergrößern anklicken</small>
      </div>`
    }
    function fassung(e) {
      if(!e) return ''
      const diff=e.patch.split('\n').map(l=>{
        const art=l.startsWith('+')?'plus':l.startsWith('-')?'minus':''
        return `<span class="${art}">${text(l)}</span>`
      }).join('\n')
      return `<div class="ki-entwurf">
        <strong>Fassung ${e.nummer}</strong> <span class="leise">· ${text(e.name)} · ${text(e.wer)}</span>
        <p>${text(e.text)}</p>
        <div class="ki-fotos">${foto(e)}</div>
        ${e.pruefung?`<p>${text(e.pruefung)}</p>`:''}
        <details class="ki-diff"><summary>Quelltext · ${e.dateien.map(text).join(', ')}</summary>
          <small>Syntax und Anwendbarkeit geprüft, keine Funktionsprüfung · ${text(e.kennung.slice(0,10))}</small>
          <pre tabindex="0">${diff}</pre>
          ${!s.bestaetigt?schalter('entwurf-kopieren','Unbestätigten Entwurf kopieren'):''}</details>
        </div>`
    }
    function eingabe() {
      const n=notiz(),kontrolle=pruefen(),e=s.entwurf
      const wahl=auswahl()
      const m=modell(n[kontrolle?'kontrolle':'modell'])
      const hinweis=frage()?'Was möchtest du zu diesem Eintrag wissen?':s.antwort?'Was soll die KI stattdessen berücksichtigen?':
        e?'Was muss sich noch ändern?':'Was soll die KI beachten? (optional)'
      const ziel=frage()?'Frage stellen':kontrolle?'Gegenprüfen':s.antwort?.art==='einwand'?'Begründet fortsetzen':
        s.letzte?.wer===name() && s.fehler?.startsWith('Angehalten')?'Neu starten':e?'Nachbessern':'Entwurf erstellen'
      const extern=m&&!m.lokal
      const zurueck=e && !s.antwort && (!s.pruefung||s.pruefung.art==='geprueft')
      if(kontrolle && !modelleFuer('kontrolle').some(x=>x.bereit)) {
        return `<p>Für eine technische Gegenprüfung fehlt ein unabhängiges Modell.</p>
          <div class="ki-zeile">${s.eigen?schalter('modelle','Erneut prüfen','sekundaer'):schalter('uebergeben','Zurückgeben','primaer')}
          ${schalter('anders','Nachbessern')}</div>`
      }
      return `<div class="ki-eingabe">
        ${kontrolle?'<p>Ein anderes Modell prüft Aufgabe und Änderungen ohne den bisherigen Dialog.</p>':
          `<textarea name="wunsch" rows="2" maxlength="3000" aria-label="${frage()?'Frage':'Ergänzung'}" placeholder="${hinweis}">${text(n.wunsch)}</textarea>`}
        <div class="ki-zeile">${wahl}${frage()||e||s.antwort||runde?.platz?'':`<select name="ansicht" aria-label="Betroffene Ansicht">
          ${s.ansichten.map(a=>option(a.id,a.name,a.id===(n.ansicht||s.vorschlag))).join('')}</select>`}
          ${schalter('start',extern?'Eingabe prüfen':ziel,'primaer',!m?.bereit||s.anzahl>=s.limit?'disabled':'')}
        </div>
        <div class="ki-zeile ki-hinweise">
          <small>${!m?'Wähle ein Modell.':extern?text(m.art)+' · Vor dem Senden siehst du die Eingabe.':'Bleibt auf diesem Gerät'}</small>
          ${m?.lokal?schalter('vorbereiten','Eingabe ansehen'):''}
          ${zurueck?schalter('anders',kontrolle?'Nachbessern':'Zurück'):''}
          ${kontrolle&&!s.eigen?schalter('uebergeben','Zurückgeben'):''}
          ${!frage() && s.antwort?(e?schalter('behalten','Fassung '+e.nummer+' behalten'):schalter('zuruecklegen','Neu ansetzen')):''}
        </div>
        ${s.mitBeitraegen && !kontrolle && !e?`<label class="ki-kommentare"><input type="checkbox" name="beitraege" ${n.beitraege?'checked':''}>Beiträge einbeziehen</label>`:''}
        ${runde?.platz && m?.familie==='openai'?hinweisCodex():''}
        ${m?.art==='MLX'?'<small>MLX kann warten müssen, solange das andere Qwen-Modell läuft.</small>':''}
        ${!m?.bereit && m?'<small>Dieses Modell ist nicht erreichbar. Deine Auswahl bleibt bestehen.</small>':''}
        ${s.anzahl>=s.limit?'<p>Limit erreicht. Unter „Verlauf“ lässt es sich ändern.</p>':''}</div>`
    }
    function hinweisCodex() {
      if(pruefen()) return '<small>Codex prüft diese Fassung ohne deinen privaten Thread.</small>'
      return `<small>${s?.fortsetzbar?'Deine private Codex-Sitzung wird fortgesetzt.':'Eigener Codex · private Sitzung.'} Nur freigegebene Quelltextzeilen über MCP.</small>`
    }
    function vorschau() {
      const q=versand
      const anliegen=JSON.parse(q.text),ein=anliegen.eintrag
      const teile=[ein.titel,ein.inhalt,ein.entscheidung,ein.begruendung,anliegen.vorlage?.titel,anliegen.vorlage?.inhalt,anliegen.frage,anliegen.wunsch].filter(Boolean)
      const ergaenzung=[ein.beitraege?.length?ein.beitraege.length+' Beiträge':'',anliegen.patch?'Änderungen':'',q.dateien.length?'Quelltext aus '+q.dateien.join(', '):''].filter(Boolean).join(' · ')
      return `<div class="ki-vorversand">
        <strong>${text(q.name)} · ${text(q.art)}</strong>
        <p>${text(teile.join('\n'))}</p>
        ${runde?.platz && q.art==='ChatGPT-Abo'?hinweisCodex():''}
        ${ergaenzung?`<small>${text(ergaenzung)}</small>`:''}
        <details><summary>Vollständige Eingabe · ${q.prompt.length.toLocaleString('de-DE')} Zeichen</summary>
          <pre tabindex="0" aria-label="Vollständige Eingabe">${text(q.prompt)}</pre></details>
        <small>${q.lokal?'Die Anfrage bleibt auf diesem Gerät.':'Externer Anbieter. Keine privaten oder vertraulichen Inhalte senden.'}</small>
        <div class="ki-zeile">${schalter('abbrechen','Zurück','sekundaer')}${schalter('senden',q.lokal?'Lokal starten':q.art==='Google-Abo'?'An Google senden':'An OpenAI senden','primaer')}</div>
        </div>`
    }
    function handlung() {
      if(s.lauf) {
        const l=s.lauf
        return `<div class="ki-zeile ki-lauf"><span role="status">${text(l.schritt)} · ${text(l.name)} <span class="leise" data-dauer></span></span>
          ${schalter('stoppen','Anhalten','sekundaer')}</div>`
      }
      if(versand) return vorschau()
      if(s.angebotFuerMich) return `<div class="ki-zeile">${text(s.wer)} bietet dir die Bearbeitung an. ${schalter('uebernehmen','Übernehmen','primaer')}</div>`
      if(s.angebot && s.amZug) return `<div class="ki-zeile">Übergabe angeboten. ${s.eigen?schalter('zurueckholen','Zurückholen'):'Dein Gegenüber kann jetzt übernehmen.'}</div>`
      if(!s.amZug) return `<div class="ki-zeile">${text(s.wer)} bearbeitet diese Aufgabe. ${s.eigen?schalter('zurueckholen','Zurückholen'):''}</div>`
      if(s.veraltet) return `<div class="ki-zeile">Eintrag oder Quelltext geändert. ${schalter('zuruecklegen','Neu ansetzen','sekundaer')}</div>`
      if(!modelle) return '<small role="status">Verfügbare Modelle prüfen …</small>'
      if(runde?.platz) {
        const teamaktion=runde.handlung(s,bearbeiten)
        if(teamaktion) return teamaktion
      }
      if(s.entwurf && !bearbeiten && !s.antwort && s.pruefung?.art==='geprueft') {
        const gemeinsam=runde?.platz && !s.bestaetigt
        return `${gemeinsam?`<label class="team-feld">Begründung für die Runde (optional)
          <input name="teamgrund" maxlength="280" value="${text(notiz().grund||'')}" autocomplete="off"></label>`:''}
          <div class="ki-zeile">${s.eigen?s.bestaetigt?
          schalter('export','Patch speichern','primaer')+schalter('patch','Patch kopieren','sekundaer'):
          schalter('bestaetigen',runde?.platz?'Für das Team auswählen':'Fassung '+s.entwurf.nummer+' bestätigen','primaer'):
          schalter('uebergeben','Zurückgeben','primaer')}
          ${runde?.info?.wahl?'':schalter('anders','Nachbessern','sekundaer')}</div>${runde?.platz?`<small>${gemeinsam?'Auswahl, Prüfmodell und Begründung werden für die Runde sichtbar.':'Für die Runde ausgewählt.'} Keine Änderung am Projekt.</small>`:schutz}`
      }
      return eingabe()
    }
    function zusammen() {
      if(!labor || frage() || runde?.platz) return ''
      const ein=s.einladbar[0]
      if(!s.partner && !ein) return ''
      return `<details class="ki-teilen" ${details?'open':''}><summary>Auf diesem Mac übergeben</summary>
        ${!s.partner?`<small>${text(ein.name)} darf Aufträge, Fassungen und Prüfungen lesen und Läufe anhalten. Fragen und Abos bleiben privat.</small>
          ${schalter('teilen','Mit '+text(ein.name)+' teilen','sekundaer')}`:
          `<small>Mit ${text(s.eigen?s.partner:s.auftraggeber)} geteilt · Bearbeitung: ${s.amZug?'Du':text(s.wer)}${s.angebot?' · Übergabe offen':''}</small>
          <div class="ki-zeile">${s.amZug && !s.angebot && (s.eigen || !s.entwurf || bearbeiten || s.antwort || (s.pruefung&&s.pruefung.art!=='geprueft'))?schalter('uebergeben',s.eigen?'Bearbeitung anbieten':'Zurückgeben','sekundaer'):''}
          ${s.eigen?schalter('widerrufen','Zugriff beenden'):''}</div>`}
        ${s.eigen && navigator.userAgent.includes('Electron/')?'<small>Öffne das zweite Profil über „Fenster → Zweites Testprofil öffnen“.</small>':''}
        </details>`
    }
    function verlauf() {
      const zeile=v=>`<li>${text(v.wer)} · ${text(v.text)}
        <small>${wann(v.zeit)}${v.verbrauch?.eingang!=null?' · '+v.verbrauch.eingang+' ein / '+v.verbrauch.ausgang+' aus (Tokens)':v.verbrauch?.gesamt?' · '+v.verbrauch.gesamt.toLocaleString('de-DE')+' Tokens':''}</small></li>`
      return `<details class="ki-verlauf" ${archiv?'open':''}><summary>Verlauf · ${s.anzahl} von ${s.limit} Läufen</summary>
        ${s.frueher.map(v=>`<p>Fassung ${v.nummer} · ${text(v.text)}
          ${!runde?.info?.wahl && !v.veraltet && s.amZug?schalter('zurueck:'+v.kennung,'Wiederherstellen'):''}</p>`).join('')}
        <ol>${[...s.verlauf].reverse().map(zeile).join('')}</ol>
        <div class="ki-zeile">
          ${frage()||s.eigen?`<label>Limit <input type="number" name="limit" value="${s.limit}" min="${Math.max(s.anzahl,1)}" max="100"></label>${schalter('limit','Ändern')}`:''}
          ${schalter('modelle','Modelle neu prüfen')}
          ${!runde?.info?.wahl && s.amZug && !s.veraltet && (s.entwurf || frage() && s.antwort)?schalter('zuruecklegen','Neu ansetzen'):''}
        </div>
        <small>Auch abgebrochene Anfragen zählen. Kein automatischer Neustart.</small></details>`
    }
    function zeichnen() {
      const f=merken()
      const code=aufgabe&&!frage()
      const problem=fehler||runde?.problem||s?.fehler

      const geteilt=labor && code && !runde?.offen && s?.partner
      const titel=runde?.offen?'Lokale Testgruppe':!code?'KI fragen':
        geteilt?'Geteilt mit '+text(s.eigen?s.partner:s.auftraggeber):labor?'Lokaler Test':'Privater Entwurf'
      wurzel.hidden=aufgabe&&!labor&&!offen
      if(!offen) {
        wurzel.innerHTML=schalter('oeffnen',icon(aufgabe?'code':'chat',17)+(aufgabe?'Mit KI umsetzen':titel)+
          (s?.lauf?' · läuft':s?.entwurf?' · Fassung '+s.entwurf.nummer:'')+icon('rechts',14),'weiter','aria-expanded="false"')
        return
      }
      const geschlossen=!!s?.gesperrt
      wurzel.innerHTML=`<div class="ki-innen">
        <div class="ki-kopf ki-zeile">
          <strong>${icon(code?'code':'chat',17)}${titel}</strong>
          ${labor&&runde&&code&&!versand?schalter(runde.offen?'runde-aus':'runde-liste',runde.offen?'Einzelarbeit':'Lokale Testgruppe'):''}
          ${aufgabe&&!runde?.offen?schalter('modus',code?'KI fragen':'Umsetzen'):''}
          ${schalter('schliessen',icon('schliessen',16),'symbol','aria-label="KI schließen"')}
        </div>
        <div class="ki-meldung" role="alert" ${problem?'':'hidden'}>${text(problem||'')}</div>
        ${s?.letzte?.wunsch && !frage() && s.letzte.wer!==name()?`<small>Letzter Auftrag von ${text(s.letzte.wer)}: ${text(s.letzte.wunsch)}</small>
          ${s.fehler && s.amZug && !s.angebot && !s.veraltet && !versand && !s.lauf && modelle?schalter('anliegen','Anweisung übernehmen'):''}`:''}
        ${meldung?`<small role="status">${text(meldung)}</small>`:''}
        ${runde?.offen?runde.kopf:''}
        ${runde?.offen && !runde.privat?runde.inhalt(s):geschlossen?'<p>Für die gemeinsame Bearbeitung muss der Auftraggeber die Entwürfe mit dir teilen.</p>':
          !s?fehler?schalter('laden','Erneut versuchen'):'<small role="status">Laden …</small>':
          `${versand?'':fassung(s.entwurf)+antwort(s.pruefung)+antwort(s.antwort)}
            ${code && !labor && !runde?.offen && !versand && !s.lauf && !s.veraltet && s.entwurf && !s.entwurf.gitGeteilt && s.eigen && s.amZug && !s.angebot && !s.antwort && !bearbeiten?
              '<div class="ki-zeile">'+schalter('vorschlag','Als Vorschlag teilen','primaer')+'<small>Die Auswahl trifft das Team in der Aufgabe.</small></div>':''}
            ${handlung()}
            ${runde?.platz && !versand?runde.fuss(s):''}
            ${!s.lauf && !versand?`<div class="ki-fuss">${verlauf()}${zusammen()}</div>`:''}`}
        </div>`
      auswahlGestalten(wurzel.querySelectorAll('select'))
      if(fokus) {
        const el=finden(fokus)
        fokus=null
        el?.focus({preventScroll:true})
        el?.scrollIntoView({block:'nearest'})
      } else zurueck(f)
      uhr()
    }

    function uhr() {
      const el=finden('[data-dauer]')
      if(el && s?.lauf) el.textContent='· '+Math.max(0,Math.floor((Date.now()-s.lauf.seit)/1000))+' s'
    }
    async function zeigen(v) {
      if(!da()) return
      if(runde?.platz && v.runde) runde.abgleichen(v.runde)
      if(runde?.platz) runde.aktualisierePrivat(v)
      const neu=v.entwurf?.kennung!==s?.entwurf?.kennung
      if(neu) {bilder=null;vorher=false;bearbeiten=false;notiz().grund=''}
      if(v.gesperrt) {details=false;archiv=false;versand=null;bilder=null}
      if(v.fehler && v.letzte?.wer===name() && v.amZug && (!s||!s.amZug||s.lauf)) {
        const n=notiz()
        if(!n.wunsch) Object.assign(n,{wunsch:v.letzte.wunsch,beitraege:v.letzte.beitraege,ansicht:v.letzte.ansicht})
        n[v.letzte.art==='kontrolle'?'kontrolle':'modell']=v.letzte.modell
        if(v.entwurf && v.letzte.art==='entwurf') bearbeiten=true
      }
      if(s?.lauf && !v.lauf && !v.fehler) {
        if(s.lauf.wer===name() && s.lauf.art!=='kontrolle') notiz().wunsch=''
        if(v.pruefung?.art==='nacharbeit') bearbeiten=true
      }
      if(v.version!==s?.version || v.veraltet) versand=null
      if(v.gesperrt||!v.amZug) bearbeiten=false
      if(s?.gesperrt && !v.gesperrt && !modelle) modelle=await senden('modelle')
      s=v
      zeichnen()
      if(!v.entwurf || bilder || !offen || versand) return
      const kennung=v.entwurf.kennung
      const aus=await senden('bilder',{kennung})
      if(s.entwurf?.kennung!==kennung || !da()) return
      bilder=aus;bildId=kennung
      if(finden('.ki-fotos')) finden('.ki-fotos').innerHTML=foto(v.entwurf)
    }

    function warten() {
      clearTimeout(intervall)
      if(!offen || !da() || runde?.offen&&!runde.platz) return
      intervall=setTimeout(async()=>{
        if(!offen || !da()) return
        if(!laedt) {
          const nr=abfrage
          try {
            const v=await senden('stand')
            if(nr!==abfrage || laedt || !da()) return
            const team=runde?.platz && runde.abgleichen(v.runde)
            if(team || v.version!==s?.version || v.veraltet!==s?.veraltet ||
              v.gesperrt!==s?.gesperrt || v.lauf?.schritt!==s?.lauf?.schritt) await zeigen(v)
            else uhr()
          } catch(e) {
            if(nr===abfrage && !laedt && da()) {
              if(runde?.platz && e.status===403) {runde.sperren(e);s=null;bilder=null;versand=null}
              if(!fehler) {fehler=e.message;zeichnen()}
            }
          }
        }
        warten()
      },s?.lauf?950:4000)
    }
    async function laden() {
      if(runde?.offen && !runde.platz) return zeichnen()
      const v=await senden('stand')
      await zeigen(v)
      if(!v.gesperrt && !modelle) {
        modelle=await senden('modelle')
        if(!da()||!offen) return
        if(!s.lauf && !s.entwurf && !matchMedia('(pointer:coarse)').matches) fokus='textarea'
        zeichnen()
      }
    }
    function ziel() {
      const n=notiz(),a=typ()
      return {art:a,modell:a==='kontrolle'?n.kontrolle:n.modell,wunsch:a==='kontrolle'?'':n.wunsch,
        ansicht:frage()?undefined:runde?.info?.ansicht||s.entwurf?.ansicht||s.antwort?.ansicht||n.ansicht||s.vorschlag,beitraege:a!=='kontrolle'&&n.beitraege}
    }
    async function ausfuehren(aktion) {
      if(aktion.startsWith('runde-')){
        if(aktion.startsWith('runde-bild:')||aktion.startsWith('runde-uebernehmen:')||aktion==='runde-einzelarbeit'){
          meldung='Fassung auf diesem Gerät prüfen …'
          zeichnen()
        }
        const wechsel=await runde.handeln(aktion.slice(6),s)
        meldung=''
        if(wechsel) {
          s=null;versand=null;bearbeiten=false;bilder=null;modelle=null;details=false;archiv=false
          zeichnen()
          return laden()
        }
        return zeichnen()
      }
      if(aktion==='oeffnen'||aktion==='laden'||aktion==='modus') {
        if(aktion==='modus') {
          art=frage()?'entwurf':'frage'
          s=null;versand=null;bearbeiten=false;bilder=null;details=false;archiv=false
        }
        offen=true;zeichnen()
        return laden()
      }
      if(aktion==='schliessen') {
        offen=false;versand=null;zeichnen()
        const ziel=wurzel.hidden?document.querySelector('[data-vorschlag="neu"],[data-vorschlag="liste"]'):finden('button')
        ziel?.focus({preventScroll:true})
        return
      }
      if(aktion==='anliegen') {
        const n=notiz()
        if(n.wunsch.trim()) throw Error('Deine Ergänzung bleibt erhalten. Leere sie zuerst, um die Anweisung zu übernehmen.')
        Object.assign(n,{wunsch:s.letzte.wunsch,beitraege:s.letzte.beitraege,ansicht:s.letzte.ansicht})
        bearbeiten=!!s.entwurf
        fokus='textarea'
        return zeichnen()
      }
      if(aktion==='anders') {
        bearbeiten=!bearbeiten
        if(bearbeiten) fokus='textarea'
        return zeichnen()
      }
      if(aktion==='modelle') {
        modelle=await senden('modelle',{neu:true})
        melden('Modelle neu geprüft.');return
      }
      if(aktion==='abbrechen') {versand=null;fokus='[data-ki=start]';return zeichnen()}
      if(aktion==='kopieren') {await navigator.clipboard.writeText(s.antwort.text);return melden('Antwort kopiert.')}
      if(aktion==='start'||aktion==='vorbereiten') {
        const z=ziel()
        if(!modell(z.modell)?.bereit) throw Error('Bitte ein verfügbares Modell wählen.')
        if(frage() && !z.wunsch.trim()) {fokus='textarea';throw Error('Stelle zuerst eine Frage.')}
        if(aktion==='vorbereiten'||!modell(z.modell).lokal) {
          versand={...await senden('vorbereiten',z),ziel:z}
          fokus='.ki-vorversand summary'
          return zeichnen()
        }
        return zeigen(await senden('start',z))
      }
      if(aktion==='senden') {
        const q=versand
        versand=null
        return zeigen(await senden('start',{...q.ziel,freigabe:q.freigabe}))
      }
      if(aktion==='vorschlag') {
        const version=s.version
        const e=s.entwurf
        globalThis.mitteVorschlaege?.teilen({...e,weiter:e.gitWeiter,
          abgeben:abgabe=>senden('git-teilen',{version,kennung:e.kennung,abgabe}),aktuell:()=>da() && !s?.veraltet && s?.version===version && s.entwurf?.kennung===e.kennung})
        return
      }
      if(aktion==='entwurf-kopieren') {
        await navigator.clipboard.writeText(s.entwurf.patch)
        return melden('Unbestätigter Entwurf kopiert. Kein Freigabevermerk.')
      }
      if(aktion==='export'||aktion==='patch') {
        const e=await senden('export',{kennung:s.entwurf.kennung})
        if(aktion==='patch') {
          await navigator.clipboard.writeText(e.patch)
          return melden('Patch kopiert.')
        }
        const link=document.createElement('a')
        link.href=URL.createObjectURL(new Blob([e.patch],{type:'text/plain'}))
        link.download='mitte-'+e.kennung.slice(0,10)+'.patch'
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),30000)
        return melden('Download angefordert. Es wurde nichts veröffentlicht.')
      }
      let extra={}
      if(aktion==='stoppen') extra.kennung=s.lauf.nr
      if(aktion==='limit') extra.limit=feld('limit').valueAsNumber
      if(aktion==='teilen') extra.ziel=s.einladbar[0].id
      if(aktion==='bestaetigen'||aktion==='behalten') extra.kennung=s.entwurf.kennung
      if(aktion==='bestaetigen'&&runde?.platz) extra.grund=notiz().grund||''
      if(aktion.startsWith('zurueck:')) {extra.kennung=aktion.split(':')[1];aktion='wiederherstellen'}
      if(['zuruecklegen','wiederherstellen','behalten'].includes(aktion)) bearbeiten=false
      const neu=await senden(aktion,extra)
      if(runde?.platz && aktion==='bestaetigen') await runde.aktualisieren()
      return zeigen(neu)
    }
    function melden(t) {meldung=t;zeichnen()}
    async function klicken(aktion) {
      if(laedt||!da()) return
      laedt=true;abfrage++;fehler='';meldung=''
      wurzel.setAttribute('aria-busy','true')
      try {await ausfuehren(aktion)}
      catch(e) {
        fehler=e.message;meldung=''
        if(da()) {
          if(runde?.offen && (!runde.platz||e.status===403)){
            if(runde.platz) runde.sperren(e)
            s=null;bilder=null;versand=null
            zeichnen()
          } else {
            try {await zeigen(await senden('stand'))} catch {zeichnen()}
          }
        }
      } finally {laedt=false;wurzel.removeAttribute('aria-busy');warten()}
    }
    wurzel.addEventListener('input',e=>{
      if(e.target.name==='wunsch') notiz().wunsch=e.target.value
      if(e.target.name==='teamgrund') notiz().grund=e.target.value
    })
    wurzel.addEventListener('change',e=>{
      const el=e.target
      if(el.name==='beitraege') notiz().beitraege=el.checked
      if(el.localName!=='select' || el.name==='teamansicht') return
      notiz()[el.name]=el.value
      zeichnen()
    })
    wurzel.addEventListener('keydown',e=>{
      if(e.target.name==='wunsch' && e.key==='Enter' && (e.metaKey||e.ctrlKey) && !e.isComposing) {
        e.preventDefault();e.stopPropagation();klicken('start')
      } else if(e.key==='Escape' && !e.target.closest('dialog,select')) {
        e.preventDefault();e.stopPropagation();klicken(versand?'abbrechen':'schliessen')
      }
    })
    wurzel.addEventListener('toggle',e=>{
      if(e.target.matches('.ki-verlauf')) archiv=e.target.open
      if(e.target.matches('.ki-teilen')) details=e.target.open
    },true)
    wurzel.addEventListener('click',e=>{
      const el=e.target.closest('[data-ki]')
      if(!el) return
      e.preventDefault();e.stopPropagation()
      const a=el.dataset.ki
      if(['schmal','breit','vorher','nachher'].includes(a)) {
        if(a==='schmal'||a==='breit') schmal=a==='schmal'
        else vorher=a==='vorher'
        finden('.ki-fotos').innerHTML=foto(s.entwurf)
        finden('[data-ki="'+a+'"]').focus({preventScroll:true})
      } else if(a==='gross') {
        const dialog=document.createElement('dialog')
        dialog.className='ki-gross'
        dialog.append(el.querySelector('img').cloneNode())
        dialog.setAttribute('aria-label','Bildprobe · mit Escape oder Klick schließen')
        dialog.addEventListener('click',()=>dialog.close())
        dialog.addEventListener('close',()=>dialog.remove())
        wurzel.append(dialog);dialog.showModal()
      } else klicken(a)
    })
    async function beginnen({von,weiter,wunsch,aktion}) {
      if(!da() || laedt || runde?.offen) throw Error('Bitte die lokale Bearbeitung zuerst abschließen.')
      const privat=(aktion,mehr={})=>anfrage({seite,id,art:'entwurf',git:true,aktion,...mehr})
      abfrage++
      laedt=true
      try {
        const stand=await privat('stand')
        if(!da()) return false
        const vorhanden=stand.entwurf||stand.antwort||stand.lauf||stand.gitText||stand.veraltet||stand.fehler
        if(vorhanden && !aktion) return {auswahl:true,version:stand.version}
        if(aktion && aktion.version!==stand.version) throw Error('Der private Stand hat sich geändert. Bitte erneut öffnen.')
        const behalten=aktion?.name==='behalten'
        let neu=stand
        if(!behalten) {
          if(stand.lauf||stand.angebot||stand.geteilt||stand.gesperrt||!stand.amZug)
            throw Error('Schließe zunächst die laufende Bearbeitung ab.')
          if(von) neu=await privat('git-uebernehmen',{commit:von,weiter:!!weiter,version:stand.version})
          else if(vorhanden) neu=await privat('zuruecklegen',{version:stand.version})
        }
        if(!da()) return false
        const auswahl=await privat('modelle')
        if(!da()) return false
        if(art!=='entwurf') {art='entwurf';s=null;bilder=null}
        if(!behalten) {
          notiz().wunsch=wunsch||''
          notiz().beitraege=false
        }
        offen=true
        versand=null
        modelle=auswahl
        await zeigen(neu)
        if(!da()) return false
        bearbeiten=!!neu.entwurf && (!behalten || !!neu.entwurf.gitGeteilt)
        fokus='textarea'
        zeichnen()
        wurzel.scrollIntoView({block:'center'})
        return true
      } finally {laedt=false;warten()}
    }
    return {wurzel,schluessel,merken,zurueck,beginnen,bereit:()=>aufgabe && !labor && document.documentElement.hasAttribute('data-eigene-ki') && !runde?.offen,
      oeffnen:()=>klicken('oeffnen'),schliessen:()=>klicken('schliessen'),ende:()=>clearTimeout(intervall)}
  }

  return {
    merken(){position=aktiv?.merken()},
    bereit:()=>aktiv?.bereit(),
    beginnen:z=>aktiv.beginnen(z),
    schliessen:()=>aktiv?.schliessen(),
    zeigen(seite,id,reiter,profil,ich) {
      const ort=document.querySelector('header .oben')
      if(ort && !ort.querySelector('.ki-ort')) {
        const name=document.createElement('span')
        name.className='ki-ort'
        name.textContent='Lokal'
        const person=document.createElement('span')
        person.textContent=' · '+ich
        name.append(person)
        name.title='Eigener Arbeitsbereich auf diesem Rechner. Keine Verbindung zum Konto auf mitte.de.'
        ort.prepend(name)
      }
      const labor=new URLSearchParams(location.search).get('ki')==='1'
      const schluessel=[profil,seite,id,labor?1:0].join(':')
      const ziel=document.querySelector(seite==='wissen'?'#seite article.doku-artikel':'#seite')
      const nutzbar=profil && id && id!=='neu' && !(seite==='feedback'&&id==='erledigt') && reiter!=='bearbeiten' && (seite!=='wissen'||!reiter||reiter==='kommentare') &&
        ['aufgabe','frage','entscheidung','projekt','wissen','feedback'].includes(seite) && ziel?.querySelector(':scope > .kopf')
      if(!nutzbar || aktiv?.schluessel!==schluessel) {aktiv?.ende();aktiv=null}
      if(!nutzbar) return
      const neu=!aktiv
      aktiv??=abschnitt(seite,id,profil,ich,labor,schluessel)
      const davor=ziel.querySelector(':scope > .austausch, :scope > .reiter, :scope > .optionen')
      ziel.insertBefore(aktiv.wurzel,davor)
      if(neu) {
        if(labor) aktiv.oeffnen()
        else if(seite==='aufgabe') aktiv.wurzel.hidden=true
        else aktiv.wurzel.innerHTML=schalter('oeffnen',icon(seite==='aufgabe'?'code':'chat',17)+(seite==='aufgabe'?'Mit KI umsetzen':'KI fragen')+icon('rechts',14),'weiter','aria-expanded="false"')
      }
      if(position && !neu) aktiv.zurueck(position)
      position=null
    }
  }
})()
