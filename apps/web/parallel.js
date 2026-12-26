// Das Team sieht nur benannte, geteilte Fassungen. Die bestehende Werkbank
// rendert weiterhin den privaten Entwurf, die Modellwahl und die Prüfung.
globalThis.mitteRunde=({anfrage,schalter,option,ich,feld,wurzel})=>{
  let bereich='',platz='',info,liste,problem='',meldung='',mobil=matchMedia('(max-width:580px)').matches
  let meineAnsicht,teilenStand,absicht='',ausgewaehlt=[],einladung='',gast='',kuerzel='',freigabe=''
  const vorschauen=new Map()
  const b=(name,titel,stil='weiter',extra='')=>schalter('runde-'+name,titel,stil,extra)
  const ladung=(op,daten={})=>anfrage(op,{platz:platz||undefined,...daten})
  const meinName=()=>info?.mitglieder.find(m=>m.id===platz)?.name
  const finden=id=>info?.fassungen.find(f=>f.id===id)
  const eigene=s=>s?.entwurf && info?.fassungen.find(f=>f.kennung===s.entwurf.kennung &&
    f.id===(s.entwurf.quelle??s.entwurf.geteilt))
  const unveraendert=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  const hinweis=t=>`<small class="team-status" role="status">${text(t)}</small>`
  const eingabe=(name,label,wert,max=40)=>`<label class="team-feld">${label}
    <input name="${name}" maxlength="${max}" autocomplete="off" value="${text(wert)}"></label>`
  const auswahl=()=>`<select aria-label="Ansicht im Team" name="teamansicht">
    ${liste.ansichten.map(e=>option(e.id,e.name,e.id===(meineAnsicht||liste.ansicht))).join('')}</select>`
  const mitglieder=()=>info.mitglieder.map(m=>text(m.name)).join(', ')

  function einstieg() {
    if(!liste) return hinweis('Arbeitsräume laden …')
    if(bereich==='beitritt') return `<p>Füge die persönliche Einladung aus dem anderen MITTE-Fenster ein. Die Verbindung läuft nur über diesen Rechner oder einen lokalen Tunnel.</p>
      <label class="team-feld">Einladung<input type="password" name="teamcode" autocomplete="off" maxlength="4096" data-1p-ignore placeholder="Einladung einfügen"></label>
      <details><summary>Anderer lokaler Tunnel-Port</summary><label class="team-feld">Lokaler Port (optional)<input name="teamport" type="number" min="1024" max="65535"></label></details>
      <div class="ki-zeile">${b('liste','Zurück')}${b('beitreten','Beitreten','primaer')}</div>
      <small>Der Code gilt einmal. Dein Codex-Konto bleibt auf deinem Gerät.</small>`
    if(bereich==='neu') return `<div class="team-text"><strong>${text(liste.aufgabe.titel)}</strong>
      <p>${text(liste.aufgabe.inhalt)}</p></div>
      ${eingabe('teamname','Dein Name in der Runde',kuerzel||ich)}
      <div class="ki-zeile">${auswahl()}${b('erstellen','Arbeitsraum öffnen','primaer')}${b('liste','Zurück')}</div>
      <small>Geteilt werden Titel, Beschreibung und später nur die Fassungen, die du selbst teilst. Keine Kommentare, privaten Anweisungen oder Kontodaten.</small>`
    return `${liste.liste.length?`<div class="team-liste">${liste.liste.map(p=>b('platz:'+p.id,
      `<span>${text(p.titel)}</span><small>${p.abgeschlossen?'Abgeschlossen':p.leitung?'Leitung':'Mitglied'}</small>${icon('rechts',15)}`,'team-zeile')).join('')}</div>`:
      '<p>Eine Aufgabe, mehrere Entwürfe. Jede Person arbeitet zunächst für sich. Erst beim Teilen wird eine Fassung für die Runde sichtbar.</p>'}
      <div class="ki-zeile">${liste.eigen?b('neu','Neuer Arbeitsraum','sekundaer')+b('beitritt','Mit Einladung beitreten'):hinweis('Öffne nach der Einladung den Arbeitsraum dieser Aufgabe.')}</div>`
  }

  function kopf() {
    const reiter=(id,label)=>b(id,label,'team-reiter','aria-pressed="'+(bereich===id)+'"')
    return `<div class="team-oben">
      <span>${icon('team',15)}Runde ${info.runde} · ${text(meinName())} · ${info.leitung?'Leitung':'Mitglied'}</span>
      ${b('liste','Arbeitsräume')}</div>
      <details class="team-aufgabe" ${info.aufgabe.id!==liste.aufgabe.id||info.stand!==liste.stand?'open':''}>
        <summary>${text(info.aufgabe.titel)}</summary><p>${text(info.aufgabe.inhalt)}</p></details>
      <div class="team-reiterleiste">${reiter('mein','Mein Entwurf')}
        ${reiter('vergleich','Vergleich · '+info.fassungen.length)}${reiter('personen','Team · '+info.mitglieder.length)}</div>
      ${info.netzfehler?hinweis(info.netzfehler):''}
      ${info.wahl?hinweis('Ausgewählt: '+(finden(info.wahl.id)?.titel||'Fassung')+' · geprüft mit '+info.wahl.pruefer)+
        (info.wahl.grund?`<p>${text(info.wahl.grund)}</p>`:''):''}`
  }

  function personen() {
    const zeile=(m,offen=false)=>`<div class="team-person"><span>${text(m.name)}${m.id===platz?' (du)':''}</span>
      <small>${m.leitung?'Leitung':offen?'Eingeladen':'Mitglied'}</small>
      ${!m.leitung&&info.leitung?b('widerrufen:'+m.id,'Zugang beenden'):''}</div>`
    const test=info.zweitprofil && !info.mitglieder.some(m=>m.name===info.zweitprofil)
    return `${info.mitglieder.map(m=>zeile(m)).join('')}${info.einladungen.map(m=>zeile(m,true)).join('')}
      ${info.leitung&&!info.wahl?`<div class="team-einladen">
      ${eingabe('teamgast','Name der eingeladenen Person',gast)}
      <div class="ki-zeile">${b('einladen','Einladung kopieren','sekundaer')}</div>
      <small>Die Einladung gilt einmal für 15 Minuten. Gib ihn nur der eingeladenen Person. Sie sieht die Aufgabe und alle geteilten Fassungen, nicht deinen Codex.</small>
      <details><summary>Auf einem zweiten Mac mitarbeiten</summary>
        <p>${info.port?'Port '+info.port+'. ':''}Dieselbe Version mit eigener Codex-Anmeldung starten. Auf dem anderen Mac den angegebenen Port per SSH-Tunnel verbinden. In einer Aufgabe „Parallel arbeiten“ und „Mit Einladung beitreten“ wählen.</p>
        <small>Kein Internet-Link. Die App auf diesem Mac muss geöffnet bleiben.</small>
      </details>
      ${test?`<div class="ki-zeile">${b('lokal','Zweites Testprofil hinzufügen')}</div>`:''}
      ${info.zweitprofil?`<small>${text(info.zweitprofil)}: Fenster → Zweites Testprofil öffnen. Das Testprofil nutzt nur lokale Modelle.</small>`:''}
      </div>`:''}`
  }
  function teilen(s) {
    return `<div class="team-teilen">
      ${eingabe('teamtitel','Name für diese Fassung',freigabe,100)}
      <small>Für ${mitglieder()} und später eingeladene Mitglieder: Anzeigename, Bezeichnung, beteiligte Modellfamilien und die oben gezeigten Quelltextänderungen. Kein Chat, keine Zugangsdaten. Die Fassung bleibt in der Runde erhalten.</small>
      <div class="ki-zeile">${b('teilen','Jetzt teilen','primaer')}${b('mein','Zurück')}</div>
    </div>`
  }

  function handlung(s,bearbeiten) {
    const f=eigene(s)
    if(info.wahl) {
      if(info.wahl.id===f?.id && info.leitung && s.pruefung?.art==='geprueft') return ''
      return `<div class="ki-zeile">${b('vergleich','Zur Auswahl','sekundaer')}</div>`
    }
    if(!s?.entwurf || s.antwort || bearbeiten) return ''
    if(bereich==='teilen') return teilen(s)
    if(f && info.leitung) return ''
    return `<div class="ki-zeile">
      ${f?b('vergleich','Im Vergleich öffnen','sekundaer'):b('freigeben','Mit dem Team teilen','primaer')}
      ${schalter('anders','Nachbessern','sekundaer')}</div>
      ${hinweis(f?'Diese Fassung wurde geteilt. Die Leitung entscheidet nach der Gegenprüfung.':'Nur für dich sichtbar. Vor dem Teilen bestimmst du die Bezeichnung.')}`
  }

  function vergleich(s) {
    const eintraege=info.fassungen
    if(!eintraege.length) return '<p>Noch keine geteilte Fassung. Der erste Entwurf bleibt privat, bis ihn jemand teilt.</p>'
    const tasten=eintraege.map(f=>{
      const an=ausgewaehlt.includes(f.id)
      return b('bild:'+f.id,`<span>${text(f.titel)}</span>
        <small>${text(f.name)}${f.autor===platz?' · du':''}${f.von?' · aufbauend auf '+text(finden(f.von)?.titel||'Vorgänger'):''}</small>`,
        'team-option','aria-pressed="'+an+'"')
    }).join('')
    const tafeln=ausgewaehlt.map(id=>{
      const f=finden(id),daten=vorschauen.get(id)
      if(!f || !daten) return ''
      const gewaehlt=info.wahl?.id===id
      return `<div class="team-spalte">
        <strong>${text(f.titel)}</strong> <small>${text(f.name)} · ${text(f.familien.map(k=>({openai:'OpenAI',gemini:'Gemini',qwen:'Qwen'})[k]).join(', '))}</small>
        <button type="button" class="ki-bild" data-ki="gross" aria-label="Vorschau vergrößern: ${text(f.titel)}">
          <img alt="${text(f.titel)}" src="data:image/png;base64,${daten.fotos[mobil?'schmalnachher':'breitnachher']}"></button>
        <details class="ki-diff"><summary>Quelltext</summary><pre tabindex="0">${text(daten.patch)}</pre></details>
        ${gewaehlt?hinweis('Ausgewählt'):info.wahl?'':eigene(s)?.id===id?
          b('mein',info.leitung?'Zur Gegenprüfung':'Mein Entwurf','sekundaer'):
          b('uebernahme:'+id,'Als Grundlage verwenden','sekundaer',s.lauf?'disabled':'')}
      </div>`
    }).join('')
    return `<p>Wähle bis zu zwei Fassungen aus. Die Bildprobe läuft auf deinem Gerät.</p>
      <div class="team-optionen">${tasten}</div>
      ${tafeln?`<div class="ki-paar" role="group" aria-label="Vergleichsbreite">
        ${b('desktop','Desktop','ki-wahl','aria-pressed="'+!mobil+'"')}${b('handy','Handy','ki-wahl','aria-pressed="'+mobil+'"')}</div>
        <div class="team-tafeln">${tafeln}</div>`:''}
      ${absicht?`<div class="team-frage">„${text(finden(absicht)?.titel)}“ als neue private Fassung übernehmen? Dein bisheriger Entwurf bleibt im Verlauf.
        <div class="ki-zeile">${b('uebernehmen:'+absicht,'Übernehmen','primaer')}${b('vergleich','Abbrechen')}</div></div>`:''}`
  }

  function inhalt(s) {
    if(!bereich) return ''
    if(!info) return einstieg()
    if(bereich==='personen') return personen()
    if(bereich==='vergleich') return vergleich(s)
    return ''
  }
  function fuss(s) {
    if(!info||!s||s.lauf||info.wahl) return ''
    return `<div class="team-privat">
      ${!s.entwurf && !s.antwort && info.leitung?b('einzelarbeit','Meine Einzelarbeit als Entwurf laden'):''}
      <small>${s.fortsetzbar?'Eigene Codex-Sitzung · ':''}Gemeinsamer Ausgangsstand · ${text(info.basis.slice(0,8))}</small>
      </div>`
  }
  function abgleichen(neu) {
    if(!neu || neu.ich!==platz) return false
    const anders=!unveraendert(info,neu)
    info=neu
    return anders
  }
  async function aktualisieren() {
    if(!platz) return false
    return abgleichen(await ladung('stand'))
  }
  async function handeln(k,s) {
    const [ziel,id]=k.split(':')
    problem='';meldung='';absicht=''
    if(ziel==='liste'||ziel==='aus') {
      platz='';info=null;vorschauen.clear();ausgewaehlt=[];einladung='';freigabe=''
      bereich=ziel==='aus'?'':'liste'
      if(bereich) liste=await ladung('liste')
      return true
    }
    if(['neu','beitritt','mein','vergleich','personen','freigeben'].includes(ziel)) {
      if(ziel==='neu'||ziel==='beitritt') {platz='';info=null}
      if(ziel==='freigeben') {
        teilenStand={version:s.version,kennung:s.entwurf.kennung}
        freigabe=''
      }
      bereich=ziel==='freigeben'?'teilen':ziel
      return false
    }
    if(ziel==='erstellen'||ziel==='beitreten'||ziel==='platz') {
      let neu=id
      if(ziel==='erstellen') neu=(await ladung('neu',{ansicht:feld('teamansicht').value,name:feld('teamname').value.trim(),stand:liste.stand})).platz
      else if(ziel==='beitreten') {
        const code=feld('teamcode').value.trim()
        feld('teamcode').value=''
        neu=(await ladung('beitreten',{einladung:code,tunnel:feld('teamport')?.valueAsNumber||undefined})).platz
      }
      // Kein Polling für einen nicht erreichbaren Raum. Erst nach
      // bestätigtem Abruf wechselt das gesamte Fenster in die Mitgliedschaft.
      const stand=await ladung('stand',{platz:neu})
      info=stand
      platz=neu
      bereich='mein'
      return true
    }
    if(ziel==='einladen') {
      const r=await ladung('einladen',{name:feld('teamgast').value.trim()})
      einladung=r.einladung
      try {
        await navigator.clipboard.writeText(einladung)
        einladung='';gast=''
        meldung='Einladung kopiert. Für ein anderes Gerät: lokaler Tunnel auf Port '+r.port+'.'
      } catch {
        meldung='Zwischenablage gesperrt. Bitte erneut kopieren oder den Zugang beenden.'
      }
      bereich='personen'
    } else if(ziel==='kopieren') {
      await navigator.clipboard.writeText(einladung)
      einladung='';meldung='Einladung kopiert.'
    } else if(ziel==='widerrufen') {
      await ladung('widerrufen',{ziel:id});einladung='';meldung='Zugang beendet.'
    } else if(ziel==='lokal') {
      await ladung('zweitprofil');meldung='Das Testprofil kann die Aufgabe jetzt öffnen.'
    } else if(ziel==='teilen') {
      if(!teilenStand || teilenStand.version!==s.version || teilenStand.kennung!==s.entwurf?.kennung) throw Error('Bitte die aktuelle Fassung neu auswählen.')
      const geteilt=await ladung('teilen',{...teilenStand,titel:feld('teamtitel').value.trim()})
      s.entwurf.geteilt=geteilt.id
      teilenStand=null
      freigabe='';bereich='vergleich';meldung='Die Fassung ist jetzt in der Runde sichtbar.'
    } else if(ziel==='bild') {
      if(ausgewaehlt.includes(id)) ausgewaehlt=ausgewaehlt.filter(k=>k!==id)
      else {
        const f=finden(id)
        if(!vorschauen.has(id)) {
          meldung='Diese Fassung wird lokal geprüft …'
          const r=await ladung('ansehen',{ziel:id,kennung:f.kennung})
          vorschauen.set(id,r)
        }
        ausgewaehlt=[...ausgewaehlt.slice(-1),id]
        meldung=''
      }
    } else if(ziel==='handy'||ziel==='desktop') mobil=ziel==='handy'
    else if(ziel==='uebernahme') absicht=id
    else if(ziel==='uebernehmen'||ziel==='einzelarbeit') {
      await ladung(ziel,{version:s.version,...id?{ziel:id,kennung:finden(id).kennung}:{}})
      bereich='mein'
      meldung='Als private Fassung übernommen. Die anderen Entwürfe bleiben erhalten.'
      return true
    }
    await aktualisieren()
    return false
  }
  wurzel.addEventListener('input',e=>{
    if(e.target.name==='teamname') kuerzel=e.target.value
    if(e.target.name==='teamgast') gast=e.target.value
    if(e.target.name==='teamtitel') freigabe=e.target.value
    if(e.target.name==='teamansicht') meineAnsicht=e.target.value
  })
  return {
    aktualisierePrivat(s) {
      if(bereich==='teilen' && (s.version!==teilenStand?.version || s.entwurf?.kennung!==teilenStand?.kennung || s.lauf || s.veraltet)) {
        bereich='mein';teilenStand=null;freigabe=''
        meldung='Fassung geändert. Nichts geteilt. Bitte die neue Fassung prüfen.'
      }
    },
    get offen(){return !!bereich},
    get platz(){return platz},
    get mitglied(){return meinName()},
    get info(){return info},
    get bereich(){return bereich},
    get privat(){return info && ['mein','teilen'].includes(bereich)},
    get kopf(){return (info?kopf():'')+(meldung?hinweis(meldung):'')+(einladung?b('kopieren','Erneut kopieren'):'')},
    get problem(){return problem},
    sperren(e) {problem=e.message;info=null;platz='';bereich='liste';einladung='';ausgewaehlt=[];vorschauen.clear()},
    inhalt,handlung,fuss,eigene,handeln,aktualisieren,abgleichen
  }
}
