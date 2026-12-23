import { fusszeile, knopf, rahmen, sicher } from './mailvorlage.mjs'

export function rueckblickmail(ursprung,wochenbrief,name,abschnitte) {
  const basis=ursprung+'/os/'
  const titel=wochenbrief?'Diese Woche bei MITTE':'Gestern bei MITTE'
  const anrede='Hallo '+name+','
  const vorschau=wochenbrief?'Hier siehst du, was sich in der vergangenen Woche getan hat.':
    'Hier findest du die Neuigkeiten vom Vortag.'
  const einleitung=anrede+' '+vorschau.charAt(0).toLowerCase()+vorschau.slice(1)
  const beschriftung='MITTE OS öffnen'
  const art=wochenbrief?'Wochenrückblick':'Tagesrückblick'
  const ende=fusszeile(ursprung,'Du erhältst den '+art+' als Mitglied von MITTE OS. Du kannst ihn jederzeit abbestellen.')
  const neu='Changelog'
  const text=[titel,einleitung,...abschnitte.map(({rubrik,links})=>
    [rubrik,...links.map(({titel,ziel})=>titel+' → '+basis+ziel)].join('\n')),
    beschriftung+' → '+basis,wochenbrief && neu+' → '+basis+'neuigkeiten',ende.text
  ].filter(Boolean).join('\n\n')
  const link=(ziel,label)=>`<a href="${sicher(ziel)}" style="color:#196858;text-underline-offset:3px">${sicher(label)}</a>`
  const inhalt=`<div style="overflow-wrap:anywhere;word-break:break-word">
    <img src="${sicher(ursprung)}/medien/favicon.png" width="38" height="38" alt="M." style="display:block">
    <h1 class="titel" style="font-size:32px;line-height:37px;letter-spacing:-1px;margin:17px 0 12px">${titel}</h1>
    <p style="margin:0 0 22px">${sicher(einleitung)}</p>
    ${abschnitte.map(({rubrik,links})=>`
      <h2 style="margin:20px 0 8px;padding-top:16px;border-top:1px solid #e6e1d8;font-size:18px">${sicher(rubrik)}</h2>
      ${links.map(({titel,ziel})=>`<p style="margin:6px 0">${link(basis+ziel,titel)}</p>`).join('')}`).join('')}
    <div style="margin:26px 0 16px">${knopf({ziel:basis,label:beschriftung})}</div>
    ${wochenbrief?link(basis+'neuigkeiten',neu):''}
  </div>`
  return {titel,text,html:rahmen({titel,vorschau,inhalt,ende})}
}
