// Nur für lokale Projektfragen. Die Nummern entsprechen den bestehenden
// Kommentarlinks (ab 1). Eine Antwortkette hat genau einen Ausgangsbeitrag.
const unterchat=(()=>{
  function wurzel(f,nr) {
    return !!f?.projekt && !f.vorstellung && Number.isSafeInteger(nr) && nr>0 &&
      !!f.beitraege[nr-1] && f.beitraege[nr-1].antwortAuf===undefined
  }
  function zweig(beitraege,nr) {
    const sichtbar=new Set([nr])
    beitraege.forEach((b,i)=>{
      if (sichtbar.has(b.antwortAuf)) sichtbar.add(i+1)
    })
    return sichtbar
  }
  function gueltig(alt,neu,ich) {
    const vorher=new Map(alt?.fragen.map(f=>[f.id,f]))
    const fragen=new Map(neu.fragen.map(f=>[f.id,f]))
    const aufgaben=new Map(alt?.aufgaben.map(a=>[a.id,a]))
    const projekte=new Set(neu.projekte.map(p=>p.id))
    for (const f of neu.fragen) {
      const basis=vorher.get(f.id)
      if (basis && basis.abschnitt!==f.abschnitt) return false
      if (f.abschnitt===undefined) continue
      if (typeof f.abschnitt!=='string' || !f.abschnitt.trim() || f.abschnitt!==f.abschnitt.trim() ||
          f.abschnitt.length>60 || f.vorstellung || !projekte.has(f.projekt) ||
          (basis?basis.projekt!==f.projekt:f.person!==ich)) return false
    }
    for (const a of neu.aufgaben) {
      const basis=aufgaben.get(a.id)
      if (basis && basis.unterchat!==a.unterchat) return false
      if (a.unterchat===undefined) continue
      const f=fragen.get(a.frage)
      if (!wurzel(f,a.unterchat) || a.projekt!==f.projekt || !projekte.has(a.projekt)) return false
      if (basis) {
        if (basis.frage!==a.frage || basis.projekt!==a.projekt) return false
      } else if (a.erstelltVon!==ich || (alt && !wurzel(vorher.get(a.frage),a.unterchat))) return false
    }
    return true
  }
  function nummer(f) {
    if (profil().staging || !f?.projekt || f.vorstellung) return 0
    const wert=new URLSearchParams(location.search).get('unterchat')
    if (wert===null) return 0
    return /^[1-9]\d*$/.test(wert) && wurzel(f,Number(wert))?Number(wert):-1
  }
  function gruppen(liste,projektId) {
    const gruppe=new Map()
    for (const f of liste) {
      const name=profil().staging?'':f.abschnitt||''
      if (!gruppe.has(name)) gruppe.set(name,[])
      gruppe.get(name).push(f)
    }
    if (!gruppe.size) return fragenliste([],'Keine offenen Fragen',projektId)
    return [...gruppe].map(([name,fragen])=>
      (name || gruppe.size>1?abschnitt(text(name||'Ohne Abschnitt')):'')+
      fragenliste(fragen,'',projektId)).join('')
  }
  function eingabe(projektId,wert='') {
    if (profil().staging || !projektId || !findeProjekt(projektId)) return ''
    const namen=new Set(fragen.filter(f=>f.projekt===projektId && f.abschnitt).map(f=>f.abschnitt))
    return `<label>Abschnitt im Projekt (optional)
      <input name="abschnitt" list="abschnitte" autocomplete="off" maxlength="60" placeholder="Wählen oder neu benennen" value="${text(wert)}">
      <datalist id="abschnitte">${[...namen].map(n=>`<option value="${text(n)}"></option>`).join('')}</datalist>
    </label>`
  }
  function pfad(f,nr) {
    return '/os/frage/'+f.id+'?unterchat='+nr+'&amp;aus=projekt/'+f.projekt+'/fragen'
  }
  function ansicht(f,nr) {
    const zurueck=`<a class="weiter" href="/os/frage/${f.id}?aus=projekt/${f.projekt}/fragen${nr>0?'&amp;kommentar='+nr:''}">Zum ganzen Thread ${icon('rechts',16)}</a>`
    if (nr<0) return kopf('Unterchat nicht gefunden')+zurueck
    const liste=aufgaben.filter(a=>a.frage===f.id && a.unterchat===nr && a.status!=='abgelehnt')
    const ziel=ausListe('aufgabe/neu/aus-'+f.id)+'&amp;unterchat='+nr
    const links=liste.map(a=>`<a class="zweigaufgabe" href="/os/aufgabe/${a.id}?aus=frage/${f.id}" title="${text(a.titel)}">
      ${aufgabenSymbol(a.status)} <span class="nummer">${kuerzel(a)}</span><strong class="kurz">${text(a.titel)}</strong></a>`).join('')
    return kopf(text(f.titel))+
      `<div class="zweigkopf">${zurueck}
        <a class="weiter" href="/os/${ziel}">${icon('plus',15)} Aufgabe erstellen</a></div>
      ${links}`+
      diskussionsverlauf(f.beitraege,true,istAbgeschlossen(f),zweig(f.beitraege,nr))
  }
  return {wurzel,zweig,gueltig,nummer,gruppen,eingabe,pfad,ansicht}
})()

if (typeof module!=='undefined') module.exports=unterchat
