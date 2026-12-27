import { createHash, randomUUID } from 'node:crypto'
import { setTimeout as warten } from 'node:timers/promises'
import { S3Client, PutObjectCommand, GetObjectTaggingCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'

// Nur der GuardDuty-Dienst darf die Prüfmarkierung setzen. Der Webdienst
// liest keine Datei zurück, sondern speichert ausschließlich seinen geprüften Puffer.
export function guardDuty(env) {
  const {MITTE_PRUEFUNG_ID:accessKeyId,MITTE_PRUEFUNG_SCHLUESSEL:secretAccessKey,
    MITTE_PRUEFUNG_SPEICHER:Bucket,MITTE_PRUEFUNG_KONTO:ExpectedBucketOwner}=env
  if (![accessKeyId,secretAccessKey,Bucket,ExpectedBucketOwner].some(Boolean)) return null
  if (!accessKeyId || !secretAccessKey || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(Bucket||'') ||
      !/^\d{12}$/.test(ExpectedBucketOwner||'') || Bucket===env.MITTE_SICHERUNG_SPEICHER ||
      [env.MITTE_SICHERUNG_ID,env.MITTE_SES_ID,env.MITTE_TESTVERSAND_ID].includes(accessKeyId)) {
    throw new Error('Getrennten Zugang für die Virenprüfung prüfen.')
  }
  const client=new S3Client({region:'eu-central-1',credentials:{accessKeyId,secretAccessKey},
    ignoreConfiguredEndpointUrls:true,maxAttempts:2,
    requestHandler:{connectionTimeout:3000,requestTimeout:12000,throwOnRequestTimeout:true}})
  return auftrag(client,{Bucket,ExpectedBucketOwner})
}

export function auftrag(client,ziel,pause=warten) {
  return async (Body,signal)=>{
    const objekt={...ziel,Key:'eingang/'+randomUUID()}
    const ChecksumSHA256=createHash('sha256').update(Body).digest('base64')
    const optionen={abortSignal:signal}
    const antwort=await client.send(new PutObjectCommand({...objekt,Body,ChecksumSHA256,
      ContentType:'application/octet-stream',ServerSideEncryption:'AES256',IfNoneMatch:'*'}),optionen)
    // Falls die Rückmeldung zum Schreiben verloren geht, räumt S3 per Lebenszyklus auf.
    try {
      if (antwort.VersionId || antwort.ChecksumSHA256!==ChecksumSHA256) throw new Error('Prüfkopie nicht bestätigt.')
      let abstand=350
      while (true) {
        await pause(abstand,undefined,{signal})
        const {TagSet}=await client.send(new GetObjectTaggingCommand(objekt),optionen)
        const marken=TagSet.filter(tag=>tag.Key==='GuardDutyMalwareScanStatus')
        if (marken.length) return marken.length===1 ? marken[0].Value : null
        abstand=Math.min(2500,abstand*2)
      }
    } finally {
      // Das Aufräumen erhält auch nach Ablauf der Prüfung eine eigene Frist.
      try {
        await client.send(new DeleteObjectCommand(objekt),{abortSignal:AbortSignal.timeout(4000)})
      } catch {
        console.warn('Temporäre Prüfkopie konnte nicht sofort entfernt werden. Löschregel prüfen.')
      }
    }
  }
}

export class Prueffehler extends Error {
  constructor(grund) {
    super('Datei nicht freigegeben')
    this.grund=grund
  }
}

// Ein gemeinsames Zeitlimit, höchstens vier laufende Prüfungen pro Beitrag.
// Vor dem ersten dauerhaften Upload müssen ausnahmslos alle Dateien frei sein.
export async function freigeben(dateien,pruefen,frist=30000) {
  const offen=dateien.filter(b=>!b.format.startsWith('image/'))
  if (!offen.length) return
  if (!pruefen) throw new Prueffehler('fehlt')
  const abbruch=new AbortController()
  const signal=AbortSignal.any([abbruch.signal,AbortSignal.timeout(frist)])
  async function naechste() {
    while (offen.length) {
      signal.throwIfAborted()
      const datei=offen.shift()
      const ergebnis=await pruefen(datei.puffer,signal)
      signal.throwIfAborted()
      if (ergebnis==='THREATS_FOUND') throw new Prueffehler('fund')
      if (ergebnis==='UNSUPPORTED') throw new Prueffehler('format')
      if (ergebnis!=='NO_THREATS_FOUND') throw new Prueffehler('unterbrochen')
    }
  }
  const laufend=Array.from({length:Math.min(4,offen.length)},naechste)
  try {
    await Promise.all(laufend)
  } catch (fehler) {
    abbruch.abort()
    await Promise.allSettled(laufend)
    throw fehler instanceof Prueffehler?fehler:new Prueffehler('unterbrochen')
  }
}
