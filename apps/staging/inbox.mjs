import {createHmac} from 'node:crypto'
import {GetObjectCommand,S3Client} from '@aws-sdk/client-s3'
import PostalMime from 'postal-mime'

const grenze=2*1024*1024

// Nur das Ereignis der Empfangsregel liefert den geprüften Empfänger und die Prüfergebnisse.
function eingang({mail,receipt}={},lokal=false) {
  if (!mail || receipt?.recipients?.length!==1 || !/^[a-zA-Z0-9_-]{1,128}$/.test(mail.messageId||'')) return
  const ok=art=>receipt[art+'Verdict']?.status==='PASS'
  if (!ok('spam') || !ok('virus') || !ok('dmarc') || !(ok('dkim') || ok('spf'))) return
  const ziel=receipt.recipients[0]
  if (/^[btl]-[a-f0-9]{48}@antwort\.mitte\.de$/.test(ziel) ||
    lokal && /^t-[a-f0-9]{48}@antwort\.example\.org$/.test(ziel)) return ziel
}

export async function empfang(ses,roh,schluessel,lokal=false) {
  const ziel=eingang(ses,lokal)
  if (!ziel || roh.length>grenze) return
  if (!schluessel || schluessel.length<32) throw Error('Empfangsschlüssel fehlt.')
  const brief=await PostalMime.parse(roh)
  const kopf=art=>brief.headers.filter(f=>f.key===art).map(f=>f.value)
  if (!brief.from?.address || kopf('from').length!==1) return
  if (!ziel.startsWith('b-')) {
    const {kalenderantwort}=await import('./kalenderantwort.mjs')
    const antwort=kalenderantwort(brief,ziel)
    if (!antwort) return
    // DTSTAMP hat nur Sekunden. Innerhalb derselben Sekunde ordnet der unveränderliche SES-Eingang
    // die Antwort gegenüber einem Klick im Browser ein, auch bei erneuter Zustellung.
    const eingetroffen=Date.parse(ses.mail.timestamp)
    if (Math.floor(eingetroffen/1000)*1000===antwort.stand) antwort.stand=eingetroffen
    const daten=JSON.stringify({...antwort,zeit:Date.now()})
    return {daten,signatur:createHmac('sha256',schluessel).update(daten).digest('hex')}
  }
  const token=ziel.slice(2,50)
  if (kopf('auto-submitted').some(w=>w.trim().toLowerCase()!=='no') ||
    kopf('list-id').length || kopf('precedence').some(w=>/bulk|list|junk/i.test(w))) return
  // Keine Anhänge, zitierten Antwortlinks oder vollständigen Nachrichtenköpfe weitergeben.
  const text=(brief.text||'').replace(/\r/g,'').split(/^(?:>|On .+wrote:|Am .+schrieb .*:|[- ]+Original (?:Message|Nachricht)[- ]+|Von: .+@)/im,1)[0]
    .replace(/[0-9a-f]{48}/gi,'[privater Link]').trim()
  if (!text || text.length>20000) return
  const daten=JSON.stringify({zeit:Date.now(),id:ses.mail.messageId,token,text,von:brief.from.address})
  return {daten,signatur:createHmac('sha256',schluessel).update(daten).digest('hex')}
}

// Separater Einstieg für AWS Lambda. Der Webdienst benötigt keinen Lesezugriff auf den Posteingang.
export async function handler(event) {
  const s3=new S3Client({region:'eu-central-1'})
  const ergebnisse=[]
  try {
    for (const {ses} of event.Records) {
      const ziel=eingang(ses)
      if (!ziel) continue
      const termin=!ziel.startsWith('b-')
      const test=ziel.startsWith('t-')
      const geheimnis=test?process.env.MITTE_TERMINPOST_GEHEIMNIS:
        termin?process.env.MITTE_LIVE_TERMINPOST_GEHEIMNIS:process.env.MITTE_POST_GEHEIMNIS
      if (!geheimnis) continue
      const {Body,ContentLength}=await s3.send(new GetObjectCommand({
        Bucket:process.env.MITTE_POST_EIMER,Key:'eingang/'+ses.mail.messageId
      }))
      if (!ContentLength || ContentLength>grenze) { Body.destroy(); continue }
      const post=await empfang(ses,await Body.transformToByteArray(),geheimnis)
      if (!post) continue
      const ort=test?'https://staging.mitte.de':'https://mitte.de'
      const pfad=termin?'/api/termine/kalenderantwort':'/api/bewerben/post'
      const r=await fetch(ort+pfad,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
        headers:{'Content-Type':'application/json',Origin:ort},body:JSON.stringify(post)})
      if (!r.ok && ![400,403,404].includes(r.status)) throw Error('Übergabe an MITTE fehlgeschlagen.')
      ergebnisse.push(r.status)
    }
    // Für den Funktionstest nur Antwortcodes zurückgeben, keine Inhalte oder Adressen.
    return ergebnisse
  } finally { s3.destroy() }
}
