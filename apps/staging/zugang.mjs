import { einladung } from '../api/einladung.mjs'
import { profilFelder, profilPruefen } from '../api/profil.mjs'
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import QRCode from 'qrcode'
import { z } from 'zod'
import { transaktion } from './daten.mjs'
import { pruefe } from './regeln.mjs'

const kennung=()=>randomBytes(32).toString('hex')
const hash=wert=>createHash('sha256').update(wert).digest('hex')
const text=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const adresse=z.string().trim().toLowerCase().max(254).pipe(z.email())
const name=z.string().trim().min(2).max(48).regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'-]+$/u)
const passwort=z.string().min(12).max(256)
const mailfeld=(mail='',fest=false)=>`<label for="username">E-Mail-Adresse</label>
  <input id="username" name="mail" type="email" autocomplete="username" data-grenze="254" value="${text(mail)}" ${fest?'readonly':'required'}>`
const kennwort=neu=>{
  const art=neu?'new-password':'current-password'
  return `<label for="${art}">${neu?'Neues Passwort':'Passwort'}</label>
    <input id="${art}" name="passwort" type="password" minlength="12" data-grenze="256" autocomplete="${art}"
      ${neu?'passwordrules="minlength: 12; maxlength: 256;" placeholder="Mindestens 12 Zeichen"':''} required>`
}
const fehler=meldung=>meldung?`<p id="fehler" role="alert">${text(meldung)}</p>`:''
const codefeld=(titel,meldung)=>`<label for="einmalcode">${titel}</label>
  <input id="einmalcode" name="code" type="text" inputmode="numeric" pattern="[0-9]{6}" data-grenze="6"
    autocomplete="one-time-code" data-1p-ignore required autofocus${meldung?' aria-invalid="true" aria-describedby="fehler"':''}>
  ${fehler(meldung)}`
const formular=(ziel,inhalt,taste,mitBild=false)=>`<form method="post" action="${ziel}"${mitBild?' enctype="multipart/form-data"':''}>${inhalt}<button type="submit" class="weiter">${taste}</button></form>`
const verborgen=(name,wert)=>`<input type="hidden" name="${name}" value="${text(wert)}">`
const weiter=weg=>/^\/os\/[a-zA-Z0-9%_/-]*(?:\?[\w=&%/-]*)?$/.test(weg)?weg:'/os/'
const anmeldung='<p class="wechsel"><a href="/anmelden">Zur Anmeldung</a></p>'

function anmelden(ziel,mail='',meldung='') {
  return seite('Anmelden',fehler(meldung)+formular('/anmelden',verborgen('weiter',weiter(ziel))+mailfeld(mail)+kennwort(false),'Weiter')+
    '<p class="wechsel"><a href="/registrieren">Für das Kernteam bewerben</a> · <a href="/passwort">Passwort vergessen?</a></p>')
}

// Die gespeicherten Bestätigungen unterscheiden weiterhin Registrierung und Passwortwechsel.
const zweckFuer=pfad=>pfad==='/einladung'?'registrieren':'passwort'

function anfordern(pfad,meldung='') {
  return seite(pfad==='/einladung'?'Einladung annehmen':'Passwort zurücksetzen',
    fehler(meldung)+'<p>Du brauchst eine freigegebene E-Mail-Adresse.</p>'+formular(pfad,mailfeld(),'Code anfordern')+anmeldung)
}

function mailcode(pfad,mail,meldung='',hinweis='') {
  const feld=verborgen('mail',mail)
  return seite('E-Mail bestätigen',`<p>Gib den sechsstelligen Code für <strong>${text(mail)}</strong> ein. Er gilt zehn Minuten.</p>`+
    formular(pfad,feld+codefeld('Code aus der E-Mail',meldung),'Weiter')+
    (hinweis?`<p class="wechsel" role="status">${text(hinweis)}</p>`:'')+
    `<form class="wechsel" method="post" action="${pfad}">${feld}
      <button type="submit" name="erneut" value="ja">Neuen Code anfordern</button> · <a href="${pfad}">Adresse ändern</a></form>`+anmeldung)
}

function zugangsdaten(pfad,mail,felder={},meldung='') {
  const neu=pfad==='/einladung'
  const anzeigename=neu?`<label for="anzeigename">Anzeigename</label>
    <input id="anzeigename" name="name" autocomplete="nickname" data-1p-ignore value="${text(felder.name||'')}" minlength="2" data-grenze="48" required>`:''
  return seite(neu?'Konto erstellen':'Neues Passwort wählen',fehler(meldung)+
    formular(pfad+'/abschliessen',anzeigename+(neu?profilFelder(felder,text):'')+mailfeld(mail,true)+kennwort(true),neu?'Konto erstellen':'Passwort ändern',neu)+anmeldung)
}

async function appcode(v,meldung='') {
  const schluessel=v.faktor.uri?new URL(v.faktor.uri).searchParams.get('secret'):null
  const manuell=schluessel?`<details class="einrichtung"><summary>Auf diesem Gerät einrichten</summary>
    <p>Lege in deiner Authenticator-App einen zeitbasierten Eintrag für MITTE an. Gib dort diesen Schlüssel ein und halte ihn geheim.</p>
    <code>${text(schluessel)}</code></details>`:''
  const bild=v.faktor.uri?`<p>Scanne den QR-Code einmal mit deiner Authenticator-App.</p>
    <img class="qr" width="220" height="220" alt="QR-Code zum Einrichten der App" src="${await QRCode.toDataURL(v.faktor.uri,{width:440})}">`:''
  return seite('Zweiter Faktor',bild+manuell+formular('/zweiter-faktor',codefeld('Code aus der App',meldung),'Anmelden')+anmeldung)
}

export function seite(titel,inhalt) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${titel} · MITTE</title><link rel="icon" href="/os/medien/favicon.png"><link rel="stylesheet" href="/konto.css"><script defer src="/os/eingaben.js"></script></head>
    <body class="zugang"><header><a class="marke" href="/"><img src="/os/medien/zeichen.webp" alt="">Mitte</a></header>
    <main><h1>${titel}</h1>${inhalt}<small>MITTE OS · Interne Testphase</small></main></body></html>`
}

export function zugang(pool,anbieter,versand,ursprung,speicher) {
  const offen=new Map()
  const versuche=new Map()
  function begrenzen(schluessel,maximum) {
    const jetzt=Date.now()
    for (const liste of [offen,versuche]) for (const [k,v] of liste) if (jetzt>=v.bis) liste.delete(k)
    const v=versuche.get(schluessel)??{n:0,bis:jetzt+600000}
    pruefe(versuche.size<10000 && ++v.n<=maximum,429)
    versuche.set(schluessel,v)
  }
  async function sitzung(wert) {
    if (!wert) return null
    const {rows}=await pool.query(`SELECT k.id,k.name,k.mail,k.verwaltung,k.generation,s.kennung FROM mitte.sitzung s
      JOIN mitte.konto k ON k.id=s.konto WHERE s.kennung=$1 AND s.bis>now() AND k.aktiv`,[hash(wert)])
    return rows[0]
  }
  async function codeSenden(mail,zweck) {
    const code=String(randomInt(100000,1000000))
    const {rows}=await pool.query(`INSERT INTO mitte.einmal(konto,zweck,wert,bis)
      SELECT id,$2,$3,now()+interval '10 minutes' FROM mitte.konto
      WHERE aktiv AND mail=$1 AND (uid IS NULL)=($2='registrieren')
      ON CONFLICT(konto) DO UPDATE SET zweck=$2,wert=$3,bis=excluded.bis,versuche=0
      WHERE mitte.einmal.bis<now()+interval '9 minutes' RETURNING konto`,
      [mail,zweck,hash(mail+zweck+code)])
    if (rows.length && versand.erlaubt(mail)) {
      await versand.senden(mail,'Dein Bestätigungscode',
        `Dein Code für ${ursprung} lautet ${code}. Er gilt zehn Minuten. Gib ihn nicht weiter.`)
    }
  }
  async function codePruefen(mail,zweck,code) {
    if (!/^[0-9]{6}$/.test(code)) return null
    return transaktion(pool,async db=>{
      // Auch ein falscher Code zählt. Der gültige wird im selben Schritt verbraucht.
      const {rows}=await db.query(`UPDATE mitte.einmal e SET versuche=versuche+1
        FROM mitte.konto k WHERE k.id=e.konto AND k.mail=$1 AND k.aktiv AND e.zweck=$2
        AND e.bis>now() AND e.versuche<5 RETURNING e.konto,e.wert=$3 AS passt`,[mail,zweck,hash(mail+zweck+code)])
      if (!rows[0]?.passt) return null
      const nachweis=kennung()
      await db.query(`UPDATE mitte.einmal SET zweck=$2,wert=$3,bis=now()+interval '10 minutes'
        WHERE konto=$1`,[rows[0].konto,zweck+'-geprueft',hash(nachweis)])
      return nachweis
    })
  }
  async function anmeldungBeginnen(mail,pw,ziel) {
    begrenzen('login'+mail,10)
    const k=(await pool.query('SELECT id,uid,mail,generation FROM mitte.konto WHERE mail=$1 AND aktiv',[mail])).rows[0]
    pruefe(k?.uid && passwort.safeParse(pw).success,401)
    const faktor=await anbieter.anmelden(k,pw)
    const nr=kennung()
    offen.set(nr,{k,faktor,weiter:weiter(ziel),bis:Date.now()+300000,versuche:0})
    return {ziel:'/zweiter-faktor',vorstufe:nr}
  }
  async function abschliessen(pfad,felder,nachweis) {
    const neu=pfad==='/einladung'
    const zweck=zweckFuer(pfad)+'-geprueft'
    const ablauf=()=>({status:401,html:anfordern(pfad,'Die Bestätigung ist abgelaufen. Fordere einen neuen Code an.')})
    if (!nachweis) return ablauf()
    const {rows}=await pool.query(`SELECT k.mail FROM mitte.konto k JOIN mitte.einmal e ON e.konto=k.id
      WHERE k.aktiv AND e.zweck=$1 AND e.wert=$2 AND e.bis>now()`,[zweck,hash(nachweis)])
    const mail=rows[0]?.mail
    if (!mail || (felder && mail!==felder.mail)) return ablauf()
    if (!felder) return zugangsdaten(pfad,mail)
    const anzeige=neu?name.safeParse(felder.name):null
    const pw=passwort.safeParse(felder.passwort)
    const erneut=(status,meldung)=>({status,html:zugangsdaten(pfad,mail,felder,meldung)})
    if (neu && !anzeige.success) return erneut(400,'Wähle einen Anzeigenamen mit 2 bis 48 Zeichen. Beginne mit einem Buchstaben oder einer Zahl.')
    if (!pw.success) return erneut(400,'Dein Passwort muss 12 bis 256 Zeichen lang sein.')
    const profil=neu?await profilPruefen(felder):null
    if (profil?.fehler) return erneut(400,profil.fehler)
    const foto=neu?{id:kennung().slice(0,16),pfad:kennung(),format:'image/jpeg',puffer:profil.puffer}:null
    let hochgeladen=false
    try {
      const ok=await transaktion(pool,async db=>{
        const {rows}=await db.query('SELECT id,uid FROM mitte.konto WHERE mail=$1 AND aktiv FOR UPDATE',[mail])
        const k=rows[0]
        if (!k || Boolean(k.uid)===neu) return false
        // Nur dieser Browser darf die bestätigte Adresse einmalig für diesen Zweck verwenden.
        const freigabe=await db.query(`DELETE FROM mitte.einmal
          WHERE konto=$1 AND zweck=$2 AND wert=$3 AND bis>now()`,[k.id,zweck,hash(nachweis)])
        if (!freigabe.rowCount) return false
        if (neu) {
          await db.query('SELECT pg_advisory_xact_lock(hashtext(lower($1)))',[anzeige.data])
          pruefe(!(await db.query('SELECT 1 FROM mitte.konto WHERE lower(name)=lower($1)',[anzeige.data])).rowCount,409)
          await speicher.schreiben(foto)
          hochgeladen=true
          // Das Profil gehört zum Konto und ist kein frei bearbeitbarer Bereich.
          const eintrag=randomUUID()
          await db.query(`INSERT INTO mitte.eintrag(bereich,id,autor,inhalt,fassung)
            VALUES('profil',$1,$2,$3,1)`,[eintrag,k.id,{foto:foto.id,beitrag:profil.beitrag}])
          await db.query(`INSERT INTO mitte.bild(id,bereich,eintrag,format,pfad)
            VALUES($1,'profil',$2,$3,$4)`,[foto.id,eintrag,foto.format,foto.pfad])
          const uid=await anbieter.registrieren(mail,pw.data)
          await db.query('UPDATE mitte.konto SET uid=$2,name=$3,ort=$4 WHERE id=$1',[k.id,uid,anzeige.data,profil.ort])
        } else {
          await anbieter.passwort(k.uid,pw.data)
          await sperren(db,k.id,true)
        }
        await db.query('UPDATE mitte.stand SET version=version+1')
        return true
      })
      if (!ok) return ablauf()
    } catch (e) {
      if (hochgeladen) await speicher.entfernen(foto.pfad).catch(()=>console.warn('Profilbild konnte nicht entfernt werden.'))
      if (neu && e.status===409) return erneut(409,'Dieser Anzeigename ist schon vergeben. Wähle einen anderen.')
      throw e
    }
    if (neu) {
      // Das Konto existiert bereits. Bei einer Störung bleibt die normale Anmeldung möglich.
      try {
        return {...await anmeldungBeginnen(mail,pw.data,'/os/'),nachweis:''}
      } catch {
        console.warn('Konto erstellt. Der zweite Faktor erfordert eine erneute Anmeldung.')
      }
    }
    return {ziel:'/anmelden',nachweis:'',vorstufe:''}
  }
  async function sperren(db,id,aktiv) {
    pruefe((await db.query('UPDATE mitte.konto SET aktiv=$2,generation=generation+1 WHERE id=$1 RETURNING id',[id,aktiv])).rowCount)
    await db.query('DELETE FROM mitte.sitzung WHERE konto=$1',[id])
    await db.query('DELETE FROM mitte.einmal WHERE konto=$1',[id])
    if (!aktiv) await db.query("UPDATE mitte.hinweis SET status='gesperrt' WHERE konto=$1 AND status='offen'",[id])
  }
  async function einladen(profil,empfang) {
    pruefe(profil.verwaltung,403)
    const mail=adresse.parse(empfang)
    pruefe(versand.erlaubt(mail),422)
    begrenzen('einladung:'+profil.id,20)
    const brief=einladung(ursprung,profil.name)
    await transaktion(pool,async db=>{
      // Offene Einladungen können erneut verschickt werden. Gesperrte Konten bleiben gesperrt.
      const {rows}=await db.query(`INSERT INTO mitte.konto AS k(mail) VALUES($1)
        ON CONFLICT(mail) DO UPDATE SET mail=excluded.mail WHERE k.aktiv AND k.uid IS NULL
        RETURNING id,eingeladen_am>now()-interval '1 minute' AS gerade`,[mail])
      pruefe(rows.length,409)
      pruefe(!rows[0].gerade,429)
      const ziel=String(rows[0].id)
      await db.query('UPDATE mitte.konto SET eingeladen_am=now() WHERE id=$1',[ziel])
      await db.query("INSERT INTO mitte.protokoll(konto,aktion,ziel) VALUES($1,'einladung',$2)",[profil.id,ziel])
      await versand.senden(mail,brief.titel,brief.text,brief.html)
    })
  }
  async function verwaltung(profil,felder) {
    pruefe(profil?.verwaltung,403)
    if (felder) {
      const einladen=felder.aktion==='einladen'
      const mail=einladen?adresse.parse(felder.mail):null
      if (einladen) pruefe(versand.erlaubt(mail),422)
      await transaktion(pool,async db=>{
        let id
        if (einladen) {
          const r=await db.query('INSERT INTO mitte.konto(mail) VALUES($1) ON CONFLICT DO NOTHING RETURNING id',[mail])
          pruefe(r.rowCount,409)
          id=r.rows[0].id
        } else {
          id=Number(felder.id)
          pruefe(Number.isSafeInteger(id) && id!==profil.id && ['sperren','aktivieren'].includes(felder.aktion),403)
          await sperren(db,id,felder.aktion==='aktivieren')
        }
        await db.query('INSERT INTO mitte.protokoll(konto,aktion,ziel) VALUES($1,$2,$3)',[profil.id,felder.aktion,String(id)])
        await db.query('UPDATE mitte.stand SET version=version+1')
      })
      return {ziel:'/verwaltung'}
    }
    const {rows}=await pool.query('SELECT id,name,mail,aktiv FROM mitte.konto ORDER BY id')
    return seite('Zugänge',`<p><a href="/os/mitglieder">Zurück zu den Mitgliedern</a></p>
      <p>Nur freigegebene Adressen können ein Konto erstellen. Teile den Link zu <a href="/einladung">Einladung annehmen</a> persönlich.</p>`+
      formular('/verwaltung',verborgen('aktion','einladen')+mailfeld(),'Adresse freigeben')+
      rows.map(k=>`<small>${text(k.name||'Eingeladen')} · ${text(k.mail)}${!k.aktiv?' · gesperrt':''}</small>`+
        (k.id===profil.id?'':formular('/verwaltung',verborgen('aktion',k.aktiv?'sperren':'aktivieren')+verborgen('id',k.id),
          k.aktiv?'Sperren':'Wieder freigeben'))).join(''))
  }

  async function bearbeiten({url,profil,felder,keks,vorstufe,nachweis,ip}) {
    const pfad=url.pathname
    if (pfad==='/abmelden' && felder) {
      await pool.query('DELETE FROM mitte.sitzung WHERE kennung=$1',[hash(keks)])
      offen.delete(vorstufe)
      return {ziel:'/',keks:'',vorstufe:'',nachweis:''}
    }
    if (pfad==='/verwaltung') return verwaltung(profil,felder)
    if (pfad==='/anmelden') {
      if (profil) return {ziel:'/os/'}
      if (!felder) return anmelden(url.searchParams.get('weiter'))
      const mail=adresse.parse(felder.mail)
      begrenzen('ip'+ip,90)
      try {
        return await anmeldungBeginnen(mail,felder.passwort,felder.weiter)
      } catch (e) {
        if (![401,429].includes(e.status)) throw e
        const grund=e.status===429?'Zu viele Versuche. Bitte warte zehn Minuten.':'Prüfe deine E-Mail-Adresse und dein Passwort.'
        return {status:e.status,html:anmelden(felder.weiter,mail,grund)}
      }
    }
    if (pfad==='/zweiter-faktor') {
      const v=offen.get(vorstufe)
      const neustart=()=>{
        offen.delete(vorstufe)
        const grund=v?.versuche>=5?'Zu viele falsche Codes.':'Die Anmeldung ist abgelaufen.'
        return {status:401,html:anmelden(v?.weiter,v?.k.mail,grund+' Bitte melde dich erneut an.')}
      }
      if (!v || v.bis<=Date.now() || v.versuche>=5) return neustart()
      if (!felder) return appcode(v)
      v.versuche++
      const passt=/^[0-9]{6}$/.test(felder.code) && await v.faktor.bestaetigen(felder.code)
      if (!offen.has(vorstufe) || v.bis<=Date.now()) return neustart()
      if (!passt) {
        if (v.versuche>=5) return neustart()
        return {status:401,html:await appcode(v,'Der Code ist falsch oder abgelaufen. Gib den aktuellen Code aus der App ein.')}
      }
      offen.delete(vorstufe)
      const token=kennung()
      const aktiv=await transaktion(pool,async db=>{
        const r=await db.query('SELECT 1 FROM mitte.konto WHERE id=$1 AND aktiv AND generation=$2 FOR UPDATE',[v.k.id,v.k.generation])
        if (!r.rowCount) return false
        await db.query('DELETE FROM mitte.sitzung WHERE bis<=now() OR kennung=$1',[hash(keks)])
        await db.query("INSERT INTO mitte.sitzung VALUES($1,$2,now()+interval '12 hours')",[hash(token),v.k.id])
        return true
      })
      return aktiv?{ziel:v.weiter,keks:token,vorstufe:''}:neustart()
    }
    if (pfad==='/einladung/abschliessen' || pfad==='/passwort/abschliessen') {
      return abschliessen(pfad.split('/abschliessen')[0],felder,nachweis)
    }
    if (pfad==='/einladung' || pfad==='/passwort') {
      if (profil && !felder && pfad==='/einladung') return {ziel:'/os/'}
      if (!felder) return anfordern(pfad)
      const zweck=zweckFuer(pfad)
      const mail=adresse.parse(felder.mail)
      begrenzen('ip'+ip,90)
      if (felder.code!==undefined) {
        const freigabe=await codePruefen(mail,zweck,felder.code)
        if (!freigabe) return {status:401,html:mailcode(pfad,mail,
          'Dieser Code ist ungültig. Gib den Code aus der neuesten E-Mail ein oder fordere einen neuen an.')}
        return {ziel:pfad+'/abschliessen',nachweis:freigabe}
      }
      const schluessel='code:'+zweck+':'+mail
      const letzter=versuche.get(schluessel)?.versand
      if (letzter && Date.now()-letzter<60000) {
        return mailcode(pfad,mail,'','Pro Minute ist nur eine E-Mail möglich. Verwende den letzten Code oder warte kurz.')
      }
      try {
        begrenzen(schluessel,5)
      } catch (e) {
        if (e.status!==429) throw e
        return {status:429,html:mailcode(pfad,mail,'','Bitte warte zehn Minuten, bevor du einen neuen Code anforderst.')}
      }
      versuche.get(schluessel).versand=Date.now()
      await codeSenden(mail,zweck)
      return mailcode(pfad,mail,'',felder.erneut?'Für eine freigegebene Adresse kommt der neue Code per E-Mail.':'')
    }
    pruefe(false,404)
  }
  return {sitzung,bearbeiten,einladen}
}
