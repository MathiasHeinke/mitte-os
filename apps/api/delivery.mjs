import { randomUUID } from 'node:crypto'
import { SESv2Client, SendEmailCommand, GetAccountCommand } from '@aws-sdk/client-sesv2'
import { z } from 'zod'
import MailComposer from 'nodemailer/lib/mail-composer'
import { vorschauquelle, wortmarke } from './wortmarke.mjs'

// Die Kalendereinladung ist auch ein eigener Teil der Nachricht, damit Kalenderprogramme direkt antworten können.
export function kalendermail(mail,betreff,text,html,kalender,antwort,absender='MITTE <updates@mitte.de>') {
  return new MailComposer({
    disableFileAccess:true,disableUrlAccess:true,from:absender,to:mail,replyTo:antwort,subject:betreff,text,
    html,
    icalEvent:{method:kalender.includes('\r\nMETHOD:CANCEL\r\n')?'CANCEL':'REQUEST',filename:'mitte.ics',content:kalender}
  }).compile().build()
}

// Die Freigabe gilt sowohl für Bestätigungscodes als auch für Benachrichtigungen.
export function sesVersand(umgebung,clientErstellen=optionen=>new SESv2Client(optionen)) {
  const {MITTE_SES_ID:accessKeyId,MITTE_SES_SCHLUESSEL:secretAccessKey,MITTE_SES_TESTADRESSEN:liste}=umgebung
  const ziele=new Set((liste||'').split(',').map(mail=>mail.trim().toLowerCase()))
  if (!accessKeyId || !secretAccessKey || [...ziele].some(mail=>!z.email().safeParse(mail).success)) {
    throw new Error('Für den SES-Test fehlen die Zugangsdaten oder gültige Testadressen.')
  }
  const client=clientErstellen({
    region:'eu-central-1',credentials:{accessKeyId,secretAccessKey},maxAttempts:1,
    requestHandler:{connectionTimeout:5000,requestTimeout:15000,throwOnRequestTimeout:true}
  })
  // Die Empfängerliste bleibt aktiv, bis SES den Betrieb in Frankfurt ausdrücklich freigibt.
  const automatisch=umgebung.MITTE_SES_MODUS==='automatisch'
  let produktivBis=0
  const produktiv=()=>Date.now()<produktivBis
  const erlaubt=mail=>z.email().safeParse(mail).success && (produktiv() || ziele.has(mail))
  async function pruefen() {
    if (!automatisch) return
    try {
      const konto=await client.send(new GetAccountCommand({}))
      const sperren=konto.SuppressionAttributes?.SuppressedReasons||[]
      const bereit=konto.ProductionAccessEnabled && konto.SendingEnabled &&
        sperren.includes('BOUNCE') && sperren.includes('COMPLAINT')
      produktivBis=bereit?Date.now()+15*60*1000:0
      console.log(bereit?'SES für Kontomails bereit':'SES bleibt auf Testadressen beschränkt')
    } catch {
      console.error('SES-Freigabe konnte nicht geprüft werden.')
    }
  }
  const inhalt=Data=>({Data,Charset:'UTF-8'})
  async function senden(mail,betreff,text,html,{hinweis=false,foto,fotos=[],antwort,kalender}={}) {
    if (antwort && !(kalender?/^[tl]-[a-f0-9]{48}@antwort\.mitte\.de$/:/^b-[a-f0-9]{48}@antwort\.mitte\.de$/).test(antwort)) throw new Error('Ungültige Antwortadresse.')
    if (!erlaubt(mail)) throw new Error('Diese Adresse ist für den Versandtest nicht freigegeben.')
    const titel=(umgebung.MITTE_TESTVERSAND==='aktiv'?'[MITTE Staging] ':produktiv()?'':'[MITTE Test] ')+betreff
    const adresse=antwort??(hinweis?'nicht-antworten@mitte.de':'christian@mitte.de')
    const kopf={FromEmailAddress:'MITTE <updates@mitte.de>',ReplyToAddresses:[adresse],Destination:{ToAddresses:[mail]}}
    if (kalender) {
      const Data=await kalendermail(mail,titel,text,html,kalender,adresse)
      await client.send(new SendEmailCommand({...kopf,Content:{Raw:{Data}}}))
      return
    }
    const bilder=[]
    // Manche Mailprogramme lösen Bildverweise über mehrere Nachrichten hinweg auf.
    // Jede Content-ID gilt deshalb genau für ein Bild in einer versandten Mail.
    function einbetten(id,typ,daten,quelle='cid:'+id+'@mitte.de') {
      const platzhalter=`src="${quelle}"`
      if (!html?.includes(platzhalter)) return
      const kennung=id+'-'+randomUUID()+'@mitte.de'
      html=html.replaceAll(platzhalter,`src="cid:${kennung}"`)
      bilder.push({FileName:id+(typ==='image/png'?'.png':'.jpg'),ContentType:typ,RawContent:daten,
        ContentDisposition:'INLINE',ContentId:kennung,ContentTransferEncoding:'BASE64'})
    }
    einbetten('wortmarke','image/png',wortmarke,vorschauquelle)
    if (foto) einbetten('profil','image/jpeg',foto)
    else fotos.forEach((bild,i)=>einbetten('profil-'+(i+1),'image/jpeg',bild))
    const brief={Subject:inhalt(titel),Body:{Text:inhalt(text),...(html?{Html:inhalt(html)}:{})}}
    if (bilder.length) brief.Attachments=bilder
    await client.send(new SendEmailCommand({...kopf,Content:{Simple:brief}}))
  }
  return {erlaubt,senden,pruefen,produktiv}
}
