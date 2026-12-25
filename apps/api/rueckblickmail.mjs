import { fusszeile, knopf, portraet, rahmen, sicher } from './mailvorlage.mjs'

const link=(ziel,label)=>`<a href="${sicher(ziel)}" style="color:#196858;text-underline-offset:3px">${sicher(label)}</a>`
const gruss='Für die Zukunft moderner Demokratien 🖖'
const uebersichten={
  fragen:'Alle offenen Diskussionen',entscheidungen:'Alle Entscheidungen',
  'aufgaben/fertig':'Alle erledigten Aufgaben',projekte:'Alle Projekte','aufgaben/mithelfen':'Alle Hilfegesuche'
}

function auswahl({uebersicht,anzahl,links}) {
  if (uebersicht==='fragen' && anzahl>1) {
    if (!links[0].antworten) {
      return anzahl>links.length?'Diese Woche sind '+anzahl+' Diskussionen dazugekommen. Hier sind die fünf neuesten.':
        'Diese Diskussionen warten noch auf die erste Antwort.'
    }
    return anzahl>links.length?'Von '+anzahl+' aktiven Diskussionen zeigen wir die fünf mit den meisten neuen Antworten.':
      'Die Diskussionen mit den meisten neuen Antworten stehen oben.'
  }
  if (uebersicht==='aufgaben/fertig' && anzahl>links.length) {
    return 'Diese Woche haben wir '+anzahl+' Aufgaben abgeschlossen. Hier sind die letzten fünf.'
  }
}

function willkommen({beitritte,vorgestellt,gesamt}) {
  const neu=beitritte===1?'Diese Woche ist ein neues Mitglied dazugekommen.':'Diese Woche sind '+beitritte+' neue Mitglieder dazugekommen.'
  const hallo=vorgestellt===1?'Eine Person hat sich vorgestellt.':vorgestellt+' Personen haben sich vorgestellt.'
  return [beitritte && neu,gesamt>1 && 'Wir sind jetzt '+gesamt+' Mitglieder.',vorgestellt && hallo].filter(Boolean).join(' ')
}

function abschnitt(basis,gruppe,fotos) {
  const {rubrik,links,anzahl,uebersicht,punkte}=gruppe
  const text=[rubrik]
  let html=`<h2 style="margin:22px 0 10px;padding-top:16px;border-top:1px solid #e6e1d8;font-size:18px">${sicher(rubrik)}</h2>`
  const hinweis=auswahl(gruppe)
  if (hinweis) {
    text.push(hinweis)
    html+=`<p style="margin:0 0 12px;color:#635f59;font-size:15px;line-height:22px">${sicher(hinweis)}</p>`
  }
  if (punkte?.length) {
    text.push(...punkte.map(p=>'• '+p))
    html+=`<ul style="padding-left:20px;margin:0 0 12px">${punkte.map(p=>`<li style="margin:6px 0">${sicher(p)}</li>`).join('')}</ul>`
  }
  const profile=[]
  for (const eintrag of links) {
    const {ziel,titel,konto,foto,neu,ohneAntwort}=eintrag
    const url=basis+ziel
    if (konto && ziel.startsWith('mitglieder/')) {
      profile.push(eintrag)
    } else if (konto) {
      const cid=foto?'profil-'+fotos.push(foto)+'@mitte.de':null
      const info=[neu && 'Neu dabei',ohneAntwort?'Noch ohne Antwort':'Vorstellung lesen'].filter(Boolean).join(' · ')
      text.push(titel+' · '+info+' → '+url)
      html+=`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td width="44" style="padding:6px 12px 6px 0"><a href="${sicher(url)}" style="text-decoration:none" aria-label="Vorstellung von ${sicher(titel)}">${portraet(titel,cid)}</a></td>
        <td style="padding:6px 0;line-height:21px"><strong>${link(url,titel)}</strong><br>
          <span style="font-size:14px;color:${ohneAntwort?'#a32b18':'#635f59'}">${info}</span></td>
      </tr></table>`
    } else {
      const n=eintrag.antworten
      const info=!Number.isInteger(n)?'':n===0?'Neu':n===1?'1 Antwort':n+' Antworten'
      text.push(titel+(info?' · '+info:'')+' → '+url)
      html+=`<p style="margin:7px 0">${link(url,titel)}${info?` <span style="font-size:14px;color:#635f59;white-space:nowrap">· ${info}</span>`:''}</p>`
    }
  }
  if (anzahl>links.length && uebersichten[uebersicht]) {
    text.push(uebersichten[uebersicht]+' → '+basis+uebersicht)
    html+=`<p style="margin:12px 0 0;font-size:14px">${link(basis+uebersicht,uebersichten[uebersicht]+' →')}</p>`
  }
  if (profile.length) {
    const label=gruppe.vorgestellt?'Ebenfalls neu bei MITTE':'Neu bei MITTE'
    text.push(label,...profile.map(p=>p.titel+' → '+basis+p.ziel))
    html+=`<p style="margin:14px 0 3px;font-size:14px;color:#635f59">${label}</p>
      <p style="margin:0">${profile.map(p=>link(basis+p.ziel,p.titel)).join(' · ')}</p>`
  }
  return {text:text.join('\n'),html}
}

export function rueckblickmail(ursprung,wochenbrief,name,abschnitte) {
  const basis=ursprung+'/os/'
  const titel=wochenbrief?'Diese Woche bei MITTE':'Gestern bei MITTE'
  const anrede='Hallo '+(wochenbrief?name.trim().split(/\s+/)[0]:name)+','
  const gruppe=abschnitte.find(a=>a.vorgestellt!==undefined)
  const vorschau=gruppe?willkommen(gruppe):wochenbrief?'Hier siehst du, was sich in der vergangenen Woche getan hat.':
    'Hier findest du die Neuigkeiten vom Vortag.'
  const einleitung=anrede+' '+vorschau.charAt(0).toLowerCase()+vorschau.slice(1)
  const ziel=wochenbrief?basis+'neuigkeiten':basis
  const label=wochenbrief?'Zum Changelog':'MITTE OS öffnen'
  const art=wochenbrief?'Wochenrückblick':'Tagesrückblick'
  const ende=fusszeile(ursprung,'Du erhältst den '+art+' als Mitglied von MITTE OS. Du kannst ihn jederzeit abbestellen.')
  const fotos=[]
  const teile=abschnitte.map(a=>abschnitt(basis,a,fotos))
  const text=[titel,einleitung,...teile.map(t=>t.text),label+' → '+ziel,
    wochenbrief && gruss,ende.text
  ].filter(Boolean).join('\n\n')
  const inhalt=`<div style="overflow-wrap:anywhere;word-break:break-word">
    <img src="${sicher(ursprung)}/medien/favicon.png" width="38" height="38" alt="M." style="display:block">
    <h1 class="titel" style="font-size:32px;line-height:37px;letter-spacing:-1px;margin:17px 0 12px">${titel}</h1>
    <p style="margin:0 0 22px">${sicher(einleitung)}</p>
    ${teile.map(t=>t.html).join('')}
    ${wochenbrief?`<p style="margin:16px 0 0">${link(ziel,label+' →')}</p>
      <p style="margin:24px 0 0;padding-top:20px;border-top:1px solid #e6e1d8;font-weight:bold">${gruss}</p>`:
      `<div style="margin:26px 0 16px">${knopf({ziel,label})}</div>`}
  </div>`
  return {titel,text,html:rahmen({titel,vorschau,inhalt,ende}),fotos}
}
