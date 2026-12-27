import { vorschauquelle } from './wortmarke.mjs'

// Alle Mails bleiben auch mit blockierten Bildern lesbar. Gestaltung direkt am Element
// für Mailprogramme, die den Stil im Kopf der Nachricht entfernen.
export const sicher=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

// Das Ziel enthält weder eine Empfängerkennung noch einen Zugangscode.
export function fusszeile(ursprung,hinweis,label='Benachrichtigungen verwalten') {
  const ziel=new URL(ursprung).origin+'/os/konto/benachrichtigungen'
  return {
    text:hinweis+(label?'\n'+label+' → '+ziel:''),
    html:sicher(hinweis)+(label?`<br><a href="${sicher(ziel)}" style="color:#57534d;text-decoration:underline;text-underline-offset:3px;line-height:24px">${sicher(label)}</a>`:'')
  }
}

export function portraet(name,cid) {
  if (cid) return `<img src="cid:${sicher(cid)}" alt="" width="44" height="44" style="border-radius:50%;display:block">`
  const initialen=name.split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase()
  return `<div style="width:44px;background:#efe6d5;text-align:center;border-radius:50%;font:bold 14px/44px Arial;color:#574b3e">${sicher(initialen)}</div>`
}

export function knopf({ziel,label}) {
  return `<table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td bgcolor="#b12d1a" style="border-radius:28px"><a class="aktion" href="${sicher(ziel)}" style="display:inline-block;padding:13px 22px;font:bold 16px/22px Arial,sans-serif;text-decoration:none;color:#ffffff">${sicher(label)} &nbsp;→</a></td>
  </tr></table>`
}

function codefeld(code) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td align="center" bgcolor="#f8f5ee" style="border-radius:14px;border:1px solid #e6e1d8;padding:18px 0 18px 8px;font:bold 34px/42px Arial,sans-serif;letter-spacing:8px;color:#1b1a18;white-space:nowrap">${sicher(code)}</td>
  </tr></table>`
}

function mailkopf(kontext,textlogo) {
  const [breite,hoehe]=kontext?[104,24]:[130,30]
  const logo=textlogo?'<strong style="font:bold 20px/24px Arial,sans-serif;color:#1b1a18">MITTE.</strong>'
    :`<img src="${vorschauquelle}" width="${breite}" height="${hoehe}" alt="MITTE." style="display:block;font:bold 20px/24px Arial,sans-serif;color:#1b1a18">`
  if (!kontext) return logo
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td width="${breite}" valign="middle">${logo}</td>
    <td align="right" valign="middle" class="kontext" style="font:14px/21px Arial,sans-serif;color:#6b655c;padding-left:14px;overflow-wrap:anywhere;word-break:break-word">${kontext}</td>
  </tr></table>`
}

export function mailvorlage({titel,rubrik,ueberschrift,einleitung,absaetze=[],aktion,zusatz,code,hinweis,bild,ende,textlogo}) {
  const inhalt=`
          <h1 style="margin:22px 0 14px;font-size:38px;letter-spacing:-1.6px;line-height:43px;overflow-wrap:break-word">${sicher(ueberschrift)}</h1>
          <p style="margin:0 0 ${absaetze.length?16:24}px">${sicher(einleitung)}</p>
          ${absaetze.map((absatz,i)=>`<p style="margin:0 0 ${i===absaetze.length-1?24:14}px;color:#403d39">${sicher(absatz)}</p>`).join('')}
          ${aktion?knopf(aktion):codefeld(code)}
          ${zusatz?`<p style="margin:16px 0 0"><a href="${sicher(zusatz.ziel)}" style="color:#16754c">${sicher(zusatz.label)} →</a></p>`:''}
          ${hinweis?`<p style="margin:12px 0 0;color:#6b655c;font-size:13px;line-height:19px">${sicher(hinweis)}</p>`:''}
          ${bild?`<img width="518" src="${sicher(bild.quelle)}" alt="${sicher(bild.text)}" style="display:block;margin-top:26px;width:100%;max-width:518px;height:auto;border-radius:12px;border:1px solid #e8e3da">`:''}
          <p style="margin:21px 0 0;text-align:center;font-size:15px;letter-spacing:-.3px;font-weight:bold">Mitdenken. Mitreden. Mitgestalten.</p>`
  return rahmen({titel,vorschau:einleitung,kurz:!!code,textlogo,kontext:sicher(rubrik),inhalt,ende})
}

export function rahmen({titel,vorschau,kurz,kontext,inhalt,ende,textlogo}) {
  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${sicher(titel)}</title>
  <style>
    @media (max-width:560px) {
      .rand{padding:12px 8px!important}
      .brief{padding:22px 20px 24px!important}
      .kontext{font-size:13px!important}
      .brief .titel{font-size:25px!important;line-height:29px!important}
      .aktion{padding:12px 18px!important;font-size:15px!important}
      h1{font-size:30px!important;line-height:34px!important}
    }
    @media (max-width:360px) {
      h1{font-size:26px!important;line-height:30px!important}
      .brief{padding:18px 15px 20px!important}
      .aktion{font-size:14px!important}
    }
  </style>
</head>
<body style="margin:0;background:#f3f0e9">
  <div aria-hidden="true" style="display:none;max-height:0;overflow:hidden;mso-hide:all">${sicher(vorschau)}${kurz?'&zwnj;&nbsp;'.repeat(80):''}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f0e9">
    <tr><td class="rand" align="center" style="padding:32px 12px">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fffefa;border:1px solid #e6e1d8;border-radius:20px">
        <tr><td class="brief" style="padding:28px 40px 32px;font-family:Arial,Helvetica,sans-serif;color:#1b1a18;font-size:16px;line-height:25px">
          ${mailkopf(kontext,textlogo)}
          ${inhalt}
        </td></tr>
      </table>
      <p style="max-width:500px;margin:18px auto 0;color:#6b655c;font:12px/18px Arial,sans-serif">${ende.html}</p>
    </td></tr>
  </table>
</body></html>`
}
