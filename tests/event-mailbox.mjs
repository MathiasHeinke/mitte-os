import {randomUUID} from 'node:crypto'
import ICAL from 'ical.js'
import {empfang} from '../apps/staging/posteingang.mjs'
import {kalendermail} from '../apps/api/versand.mjs'
import {sicher} from '../apps/api/mailvorlage.mjs'

// Nur für die isolierte Vorschau. Die Antwort durchläuft denselben Empfänger wie eine Kalendermail.
export function testantwort(brief,wahl,zeit=Date.now(),von=brief.mail,ziel=brief.optionen.antwort) {
  const t=new ICAL.Component(ICAL.parse(brief.optionen.kalender)).getFirstSubcomponent('vevent')
  const datum=new Date(zeit).toISOString().replace(/[-:]|\.\d{3}/g,'')
  const inhalt=['From: '+von,'To: '+ziel,'Content-Type: text/calendar; charset=UTF-8; method=REPLY','',
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MITTE//Test//DE','METHOD:REPLY','BEGIN:VEVENT',
    'UID:'+t.getFirstPropertyValue('uid'),'SEQUENCE:'+t.getFirstPropertyValue('sequence'),'DTSTAMP:'+datum,
    'ORGANIZER:mailto:'+ziel,'ATTENDEE;PARTSTAT='+wahl+':mailto:'+von,'END:VEVENT','END:VCALENDAR',''].join('\r\n')
  const pass={status:'PASS'}
  const ses={mail:{messageId:randomUUID(),timestamp:new Date(zeit).toISOString()},receipt:{recipients:[ziel],dmarcVerdict:pass,dkimVerdict:pass,spamVerdict:pass,virusVerdict:pass}}
  return {ses,roh:Buffer.from(inhalt)}
}

export function terminpostfach(post,geheimnis,ort) {
  return async({profil,url,html,antwort,weiter,res,formular})=>{
    const ziel=ort()
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(ziel)) return antwort(403)
    const meine=post.filter(p=>p.mail===profil.mail && (p.optionen?.kalender || p.optionen?.hinweis))
    const nr=formular?.get('nr')??url.searchParams.get('nr')
    if (nr!==null) {
      const brief=meine[Number(nr)]
      if (!brief) return antwort(404)
      if (!brief.optionen.kalender) return formular || url.searchParams.has('datei')?antwort(400):html(brief.html)
      if (formular) {
        const wahl=formular.get('wahl')
        if (!['ACCEPTED','DECLINED','TENTATIVE'].includes(wahl) || !brief.optionen.kalender.includes('RSVP=TRUE')) return antwort(400)
        const {ses,roh}=testantwort(brief,wahl)
        const sendung=await empfang(ses,roh,geheimnis,true)
        if (!sendung) return antwort(400)
        const r=await fetch(ziel+'/api/termine/kalenderantwort',{method:'POST',redirect:'error',
          headers:{Origin:url.origin,'Content-Type':'application/json'},body:JSON.stringify(sendung)})
        if (!r.ok) return antwort(r.status,'Die Kalenderantwort konnte nicht verarbeitet werden.')
        return weiter(url.pathname+'?antwort=1')
      }
      if (!url.searchParams.has('datei')) return html(brief.html)
      const daten=await kalendermail(brief.mail,brief.titel,brief.text,brief.html,brief.optionen.kalender,
        brief.optionen.antwort,'MITTE Test <updates@example.org>')
      res.setHeader('Content-Disposition','attachment; filename="einladung.eml"')
      return antwort(200,daten,'message/rfc822')
    }
    const gesehen=new Set()
    const nachrichten=meine.map((brief,i)=>({brief,i})).reverse().map(({brief,i})=>{
      if (!brief.optionen.kalender) return `<article><h2>${sicher(brief.titel)}</h2>
        <a href="?nr=${i}">E-Mail öffnen</a></article>`
      const t=new ICAL.Component(ICAL.parse(brief.optionen.kalender)).getFirstSubcomponent('vevent')
      const uid=t.getFirstPropertyValue('uid')
      const aktuell=!gesehen.has(uid)
      gesehen.add(uid)
      const zeit=t.getFirstPropertyValue('dtstart').toJSDate().toLocaleString('de-DE',{dateStyle:'long',timeStyle:'short'})
      return `<article>
        <h2>${sicher(brief.titel)}</h2>
        <p>${zeit} Uhr${aktuell?'':' · Frühere Fassung'}</p>
        ${aktuell && brief.optionen.kalender.includes('RSVP=TRUE')?`<form method="post">
          <input type="hidden" name="nr" value="${i}">
          <p>Kalenderantwort simulieren</p>
          <button name="wahl" value="ACCEPTED">Zusagen</button>
          <button name="wahl" value="TENTATIVE">Vielleicht</button>
          <button name="wahl" value="DECLINED">Ablehnen</button>
        </form>`:''}
        <nav><a href="?nr=${i}">E-Mail öffnen</a><a href="?nr=${i}&amp;datei">E-Mail laden (.eml)</a>
        <a href="/os/termine/${sicher(uid.split('@')[0])}">Zum Termin →</a></nav>
      </article>`
    }).join('')
    return html(`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Lokales Testpostfach · MITTE OS</title><style>
      body{max-width:640px;margin:6vh auto;padding:0 20px;font:15px/1.5 system-ui;color:#191919;background:#faf7ef}
      h1,h2{font-weight:550;letter-spacing:-.02em;margin-bottom:4px}h2{font-size:18px}
      a{color:#16754c;text-decoration:none}article{padding:10px 0 24px;border-top:1px solid #0002;overflow-wrap:anywhere}
      p{margin:4px 0 12px;color:#606060}nav{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:14px}
      form{margin:18px 0}form p{font-size:13px;margin:0 0 6px}
      button{cursor:pointer;padding:8px 12px;font:inherit;border:1px solid #0002;border-radius:10px;background:white}
      button:first-of-type{background:#16754c;color:white}</style>
      <a href="/os/termine">← Alle Termine</a><h1>Testpostfach</h1>
      <p>${sicher(profil.mail)} · Lokale Benachrichtigungen und Kalendereinladungen. Kein echter Versand.</p>
      ${url.searchParams.has('antwort')?'<p role="status">Kalenderantwort übermittelt. Den aktuellen Stand siehst du im Termin.</p>':''}
      ${nachrichten||'<p>Noch keine E-Mails.</p>'}</html>`)
  }
}
