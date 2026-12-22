import { createHash, randomBytes, randomInt } from 'node:crypto'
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
const mailfeld='<label>E-Mail-Adresse<input name="mail" type="email" autocomplete="username" maxlength="254" required></label>'
const kennwort=neu=>`<label>Passwort<input name="passwort" type="password" minlength="12" maxlength="256" autocomplete="${neu?'new-password':'current-password'}" placeholder="Mindestens 12 Zeichen" required></label>`
const codefeld=titel=>`<label>${titel}<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label>`
const formular=(ziel,inhalt,taste)=>`<form method="post" action="${ziel}">${inhalt}<button type="submit" class="weiter">${taste}</button></form>`
const verborgen=(name,wert)=>`<input type="hidden" name="${name}" value="${text(wert)}">`
const weiter=weg=>/^\/os\/[a-zA-Z0-9%_/-]*(?:\?[\w=&%/-]*)?$/.test(weg)?weg:'/os/'
const anmeldung='<p class="wechsel"><a href="/anmelden">Zur Anmeldung</a></p>'

export function seite(titel,inhalt) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${titel} · MITTE</title><link rel="icon" href="/os/medien/favicon.png"><link rel="stylesheet" href="/konto.css"></head>
    <body class="zugang"><header><a class="marke" href="/"><img src="/os/medien/zeichen.webp" alt="">Mitte</a></header>
    <main><h1>${titel}</h1>${inhalt}<small>Staging · Bitte verwende nur Testinhalte.</small></main></body></html>`
}

export function zugang(pool,anbieter,versand,ursprung) {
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
  async function bestaetigen(mail,felder,zweck) {
    const neu=zweck==='registrieren'
    const wert=hash(mail+zweck+felder.code)
    const pw=passwort.parse(felder.passwort)
    const anzeige=neu?name.parse(felder.name):null
    const ok=await transaktion(pool,async db=>{
      const {rows}=await db.query(`SELECT id,uid FROM mitte.konto WHERE mail=$1 AND aktiv FOR UPDATE`,[mail])
      const k=rows[0]
      if (!k || Boolean(k.uid)===neu) return false
      const treffer=await db.query(`UPDATE mitte.einmal SET versuche=versuche+1
        WHERE konto=$1 AND zweck=$2 AND bis>now() AND versuche<5 RETURNING wert=$3 AS passt`,[k.id,zweck,wert])
      if (!treffer.rows[0]?.passt) return false
      if (neu) {
        await db.query('SELECT pg_advisory_xact_lock(hashtext(lower($1)))',[anzeige])
        pruefe(!(await db.query('SELECT 1 FROM mitte.konto WHERE lower(name)=lower($1)',[anzeige])).rowCount,409)
        const uid=await anbieter.registrieren(mail,pw)
        await db.query('UPDATE mitte.konto SET uid=$2,name=$3 WHERE id=$1',[k.id,uid,anzeige])
      } else {
        await anbieter.passwort(k.uid,pw)
        await sperren(db,k.id,true)
      }
      await db.query('DELETE FROM mitte.einmal WHERE konto=$1',[k.id])
      await db.query('UPDATE mitte.stand SET version=version+1')
      return true
    })
    pruefe(ok,401)
  }
  async function sperren(db,id,aktiv) {
    pruefe((await db.query('UPDATE mitte.konto SET aktiv=$2,generation=generation+1 WHERE id=$1 RETURNING id',[id,aktiv])).rowCount)
    await db.query('DELETE FROM mitte.sitzung WHERE konto=$1',[id])
    await db.query('DELETE FROM mitte.einmal WHERE konto=$1',[id])
    if (!aktiv) await db.query("UPDATE mitte.hinweis SET status='gesperrt' WHERE konto=$1 AND status='offen'",[id])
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
      <p>Nur freigegebene Testadressen können sich registrieren. Teile den Link zu <a href="/registrieren">Registrieren</a> persönlich.</p>`+
      formular('/verwaltung',verborgen('aktion','einladen')+mailfeld,'Adresse freigeben')+
      rows.map(k=>`<small>${text(k.name||'Eingeladen')} · ${text(k.mail)}${!k.aktiv?' · gesperrt':''}</small>`+
        (k.id===profil.id?'':formular('/verwaltung',verborgen('aktion',k.aktiv?'sperren':'aktivieren')+verborgen('id',k.id),
          k.aktiv?'Sperren':'Wieder freigeben'))).join(''))
  }

  async function bearbeiten({url,profil,felder,keks,vorstufe,ip}) {
    const pfad=url.pathname
    if (pfad==='/abmelden' && felder) {
      await pool.query('DELETE FROM mitte.sitzung WHERE kennung=$1',[hash(keks)])
      offen.delete(vorstufe)
      return {ziel:'/',keks:'',vorstufe:''}
    }
    if (pfad==='/verwaltung') return verwaltung(profil,felder)
    if (pfad==='/anmelden') {
      if (profil) return {ziel:'/os/'}
      if (!felder) return seite('Anmelden',formular('/anmelden',verborgen('weiter',weiter(url.searchParams.get('weiter')))+mailfeld+kennwort(false),'Weiter')+
        '<p class="wechsel"><a href="/registrieren">Registrieren</a> · <a href="/passwort">Passwort vergessen?</a></p>')
      const mail=adresse.parse(felder.mail)
      begrenzen('ip'+ip,90)
      begrenzen('login'+mail,10)
      const k=(await pool.query('SELECT id,uid,mail,generation FROM mitte.konto WHERE mail=$1 AND aktiv',[mail])).rows[0]
      pruefe(k?.uid,401)
      const faktor=await anbieter.anmelden(k,passwort.parse(felder.passwort))
      const nr=kennung()
      offen.set(nr,{k,faktor,weiter:weiter(felder.weiter),bis:Date.now()+300000,versuche:0})
      return {ziel:'/zweiter-faktor',vorstufe:nr}
    }
    if (pfad==='/zweiter-faktor') {
      const v=offen.get(vorstufe)
      pruefe(v && v.bis>Date.now() && v.versuche<5,401)
      if (!felder) {
        const bild=v.faktor.uri?`<p>Scanne den QR-Code mit deiner Authenticator-App.</p>
          <img width="220" height="220" alt="QR-Code zum Einrichten der App" src="${await QRCode.toDataURL(v.faktor.uri,{width:440})}">`:''
        return seite('Zweiter Faktor',bild+formular(pfad,codefeld('Code aus der App'),'Anmelden')+anmeldung)
      }
      v.versuche++
      pruefe(/^\d{6}$/.test(felder.code) && await v.faktor.bestaetigen(felder.code),401)
      pruefe(offen.delete(vorstufe) && v.bis>Date.now(),401)
      const token=kennung()
      await transaktion(pool,async db=>{
        const r=await db.query('SELECT 1 FROM mitte.konto WHERE id=$1 AND aktiv AND generation=$2 FOR UPDATE',[v.k.id,v.k.generation])
        pruefe(r.rowCount,401)
        await db.query('DELETE FROM mitte.sitzung WHERE bis<=now() OR kennung=$1',[hash(keks)])
        await db.query("INSERT INTO mitte.sitzung VALUES($1,$2,now()+interval '12 hours')",[hash(token),v.k.id])
      })
      return {ziel:v.weiter,keks:token,vorstufe:''}
    }
    if (['/registrieren','/passwort'].includes(pfad)) {
      if (profil && !felder && pfad==='/registrieren') return {ziel:'/os/'}
      const neu=pfad==='/registrieren'
      const zweck=pfad.slice(1)
      if (!felder) return seite(neu?'Registrieren':'Passwort zurücksetzen',
        '<p>Du brauchst eine freigegebene E-Mail-Adresse.</p>'+formular(pfad,mailfeld,'Code anfordern')+anmeldung)
      const mail=adresse.parse(felder.mail)
      begrenzen('ip'+ip,90)
      if (felder.code===undefined) {
        begrenzen('code'+mail,5)
        await codeSenden(mail,zweck)
        return seite('E-Mail prüfen','<p>Wenn die Adresse freigegeben ist und zum Vorgang passt, erhältst du einen Code. Er gilt zehn Minuten.</p>'+
          formular(pfad,verborgen('mail',mail)+codefeld('Code aus der E-Mail')+
            (neu?'<label>Anzeigename<input name="name" autocomplete="nickname" minlength="2" maxlength="48" required></label>':'')+kennwort(true),
            neu?'Konto erstellen':'Passwort ändern')+anmeldung)
      }
      await bestaetigen(mail,felder,zweck)
      return {ziel:'/anmelden'}
    }
    pruefe(false,404)
  }
  return {sitzung,bearbeiten}
}
