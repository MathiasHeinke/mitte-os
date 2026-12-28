import { fusszeile, knopf, rahmen, sicher } from './mailvorlage.mjs'

// Weitere Antworten und Änderungen gehen nach der ersten Mail gemeinsam raus.
export const sammelarten=['antwort','artikel','aufgabe']
export const sammelminuten=30
const hoechstens=100
const themengrenze=20

const beitrag=typ=>['antwort','kommentar'].includes(typ)
const schritte={geschlossen:'Diskussion abgeschlossen',geoeffnet:'Diskussion wieder geöffnet'}
const kommentarNummer=ziel=>Number(new URLSearchParams(ziel.split('?')[1]).get('kommentar'))

function kuerzen(text='') {
  const zeichen=Array.from(text)
  return zeichen.length>200?zeichen.slice(0,199).join('').replace(/\s+\S{0,30}$/u,'')+'…':text
}

// Aus „Offen → In Arbeit“ und „In Arbeit → Erledigt“ wird „Offen → Erledigt“.
function zusammenfuehren(bisher,neu) {
  const felder=new Map(bisher.map(w=>[w[0],w]))
  for (const [feld,von,nach] of neu) {
    const alt=felder.get(feld)
    if (von===undefined) felder.set(feld,[feld])
    else if (alt && alt[1]===nach) felder.delete(feld)
    else felder.set(feld,[feld,alt?alt[1]:von,nach])
  }
  return [...felder.values()]
}

// Jedes Ereignis behält Art, Ziel und Inhalt. Erst beim Versand steht fest, was davon noch
// gewünscht, ungelesen und sichtbar ist. Deshalb wird hier noch nichts zusammengefasst.
export function sammeln(bisher,{art,ziel,kontext}) {
  const {ereignisse=[],weitere=0}=bisher||{}
  if (ereignisse.length>=hoechstens) return {ereignisse,weitere:weitere+1}
  return {ereignisse:[...ereignisse,{art,ziel,kontext}],weitere}
}

// Inzwischen Gelesenes, Abbestelltes und Beiträge gesperrter Konten bleiben außen vor.
export function auswahl({ereignisse,weitere},namen,erlaubt,{gelesen,stumm}={}) {
  const offen=ereignisse.filter(({art,ziel,kontext})=>{
    const thema=ziel.split('?')[0]
    const frage=thema.startsWith('frage/')?thema.slice(6):null
    if (!erlaubt(art) || !namen.has(kontext.autor) || (frage && stumm?.includes(frage))) return false
    return !(frage && beitrag(kontext.typ) && gelesen?.[frage]>=kommentarNummer(ziel))
  })
  return {ereignisse:offen,weitere:offen.length?weitere:0}
}

// Pro Thema bleiben Anzahl, Beteiligte, der letzte Auszug und der Weg zum ersten neuen Beitrag.
function gruppieren(ereignisse,namen) {
  const themen=new Map()
  for (const {ziel,kontext} of ereignisse) {
    const {typ,objekt,titel,autor}=kontext
    const thema=ziel.split('?')[0], name=namen.get(autor)
    const t=themen.get(thema)??{thema,ziel,beitraege:0,aenderungen:0,personen:new Map(),wechsel:[]}
    // Wer zuletzt beigetragen hat, steht am Ende.
    t.personen.delete(autor)
    t.personen.set(autor,name)
    if (beitrag(typ)) {
      // Der erste neue Beitrag ist als Einstieg hilfreicher als eine frühere Änderung.
      if (!t.beitraege++) t.ziel=ziel
      t.auszug={name,text:kuerzen(kontext.text)||kontext.anhang||''}
    } else {
      t.aenderungen++
      t.wechsel=zusammenfuehren(t.wechsel,schritte[typ]?[[schritte[typ]]]:kontext.wechsel||[])
    }
    themen.set(thema,Object.assign(t,{objekt,titel}))
  }
  return [...themen.values()].map(t=>({...t,personen:[...t.personen.values()]}))
}

function zaehlung({thema,beitraege,aenderungen}) {
  const antwort=/^(?:frage|feedback)\//.test(thema)
  const teile=[]
  if (beitraege) teile.push(beitraege===1?(antwort?'1 neue Antwort':'1 neuer Kommentar'):beitraege+(antwort?' neue Antworten':' neue Kommentare'))
  if (aenderungen) teile.push(aenderungen===1?'1 Änderung':aenderungen+' Änderungen')
  return teile.join(' und ')
}

function aufzaehlen(namen) {
  if (namen.length>3) return namen.slice(0,2).join(', ')+' und '+(namen.length-2)+' weitere'
  return [namen.slice(0,-1).join(', '),namen.at(-1)].filter(Boolean).join(' und ')
}

export function sammelmail(ursprung,sammlung,namen) {
  const alle=gruppieren(sammlung.ereignisse,namen)
  const themen=alle.slice(0,themengrenze)
  const weitere=sammlung.weitere+alle.slice(themengrenze).reduce((n,t)=>n+t.beitraege+t.aenderungen,0)
  const basis=ursprung+'/os/'
  const einzeln=themen.length===1 && !weitere
  const name=t=>(t.objekt?.startsWith('Aufgabe MIT-')?t.objekt.slice(8)+' ':'')+(t.titel||t.objekt||'')
  const titel=einzeln?zaehlung(themen[0])+' · '+name(themen[0]):'Neues zu '+(weitere?'mehr als ':'')+themen.length+(themen.length===1?' Thema':' Themen')
  const einleitung='Seit der letzten E-Mail ist das dazugekommen.'
  const ende=fusszeile(ursprung,'Du erhältst diese Mail, weil du an diesen Themen beteiligt bist oder sie abonniert hast. Die erste Neuigkeit senden wir sofort, weitere gesammelt nach '+sammelminuten+' Minuten.')
  const teile=themen.map(t=>{
    const url=basis+t.ziel
    const info=zaehlung(t)+' von '+aufzaehlen(t.personen)
    const wechsel=t.wechsel.map(([feld,von,nach])=>nach===undefined?feld:feld+' · '+von+' → '+nach)
    const zitat=t.auszug?.text?t.auszug.name+' schreibt „'+t.auszug.text+'“':''
    return {
      text:[name(t),info,...wechsel,zitat,'→ '+url].filter(Boolean).join('\n'),
      html:`<div style="border-top:1px solid #e6e1d8;padding:16px 0">
        <p style="margin:0;font-weight:bold"><a href="${sicher(url)}" style="color:#196858;text-underline-offset:3px">${sicher(name(t))}</a></p>
        <p style="margin:3px 0 0;font-size:14px;line-height:21px;color:#635f59">${sicher(info)}</p>
        ${wechsel.map(w=>`<p style="margin:8px 0 0;font-size:15px">${sicher(w)}</p>`).join('')}
        ${zitat?`<p style="margin:8px 0 0;font-size:15px;line-height:22px">${sicher(zitat)}</p>`:''}
      </div>`
    }
  })
  const mehr=weitere?(weitere===1?'Eine weitere Neuigkeit findest':weitere+' weitere Neuigkeiten findest')+' du in MITTE OS.':''
  const aktion=einzeln?{ziel:basis+themen[0].ziel,label:'In MITTE OS ansehen'}:{ziel:basis,label:'MITTE OS öffnen'}
  const text=[titel,einleitung,...teile.map(t=>t.text),mehr,aktion.label+' → '+aktion.ziel,ende.text].filter(Boolean).join('\n\n')
  const inhalt=`<div style="overflow-wrap:anywhere;word-break:break-word">
    <h1 class="titel" style="font-size:29px;line-height:34px;letter-spacing:-1px;margin:24px 0 12px">${sicher(titel)}</h1>
    <p style="margin:0 0 20px">${einleitung}</p>
    ${teile.map(t=>t.html).join('')}
    ${mehr?`<p style="margin:0 0 12px">${mehr}</p>`:''}
    <div style="margin-top:10px">${knopf(aktion)}</div>
  </div>`
  return {titel,text,html:rahmen({titel,vorschau:einzeln?einleitung:themen.map(name).join(' · '),inhalt,ende})}
}
