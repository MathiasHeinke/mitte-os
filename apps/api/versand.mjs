import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2'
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
  const erlaubt=mail=>ziele.has(mail)
  const inhalt=Data=>({Data,Charset:'UTF-8'})
  async function senden(mail,betreff,text,html) {
    if (!erlaubt(mail)) throw new Error('Diese Adresse ist für den Versandtest nicht freigegeben.')
    await client.send(new SendEmailCommand({
      FromEmailAddress:'MITTE <updates@mitte.de>',Destination:{ToAddresses:[mail]},
      Content:{Simple:{Subject:inhalt('[MITTE Test] '+betreff),Body:{Text:inhalt(text),...(html?{Html:inhalt(html)}:{})}}}
    }))
  }
  return {erlaubt,senden}
}
