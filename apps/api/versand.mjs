import { SESv2Client, SendEmailCommand, GetAccountCommand } from '@aws-sdk/client-sesv2'
import { z } from 'zod'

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
  async function senden(mail,betreff,text,html,{hinweis=false,foto,fotos=[],antwort}={}) {
    if (antwort && !/^b-[a-f0-9]{48}@antwort\.mitte\.de$/.test(antwort)) throw new Error('Ungültige Antwortadresse.')
    if (!erlaubt(mail)) throw new Error('Diese Adresse ist für den Versandtest nicht freigegeben.')
    const brief={Subject:inhalt((produktiv()?'':'[MITTE Test] ')+betreff),Body:{Text:inhalt(text),...(html?{Html:inhalt(html)}:{})}}
    if (foto || fotos.length) brief.Attachments=(foto?[foto]:fotos).map((bild,i)=>{
      const id=foto?'profil':'profil-'+(i+1)
      return {FileName:id+'.jpg',ContentType:'image/jpeg',RawContent:bild,ContentDisposition:'INLINE',
        ContentId:id+'@mitte.de',ContentTransferEncoding:'BASE64'}
    })
    await client.send(new SendEmailCommand({
      FromEmailAddress:'MITTE <updates@mitte.de>',ReplyToAddresses:[antwort?antwort:hinweis?'nicht-antworten@mitte.de':'christian@mitte.de'],
      Destination:{ToAddresses:[mail]},Content:{Simple:brief}
    }))
  }
  return {erlaubt,senden,pruefen,produktiv}
}
