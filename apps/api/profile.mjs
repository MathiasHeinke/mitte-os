import { kontaktAenderung, kontaktfelder, kontaktPasst } from './kontakt.mjs'
import { randomBytes } from 'node:crypto'
import sharp from 'sharp'

// Registrierung und Konto verwenden dieselbe Größenbeschränkung für Fotos.
export async function profilFormular(req) {
  const typ=req.headers['content-type']||''
  const teile=[]
  let groesse=0
  for await (const teil of req) {
    groesse+=teil.length
    if (groesse>11*1024*1024) throw Object.assign(new RangeError(),{status:413})
    teile.push(teil)
  }
  try {
    const felder=await new Response(Buffer.concat(teile),{headers:{'content-type':typ}}).formData()
    for (const [feld,wert] of felder) if (feld!=='foto' && typeof wert!=='string') throw new TypeError()
    return felder
  } catch {
    throw Object.assign(new Error('Formular ungültig'),{status:400})
  }
}

export function profilFelder(felder,esc) {
  return `<div class="profilfelder">
    <label class="fotowahl" for="profilbild">
      <span class="fotokreis"><img alt="" hidden><span>+</span></span>
      <span><strong>Profilbild auswählen</strong><span>JPEG, PNG oder WebP · bis 10 MB</span></span>
      <input id="profilbild" name="foto" type="file" accept="image/jpeg,image/png,image/webp" data-1p-ignore required>
    </label>
    <label for="wohnort">Ort</label>
    <input id="wohnort" name="ort" autocomplete="address-level2" placeholder="Stadt oder Region" data-grenze="60" required value="${esc(felder.ort||'')}">
    <label for="beitrag">Wo möchtest du unterstützen? <span>Optional</span></label>
    <textarea id="beitrag" name="beitrag" rows="2" data-grenze="300" data-1p-ignore placeholder="Zum Beispiel bei der Recherche oder beim Testen">${esc(felder.beitrag||'')}</textarea>
    <p>Bild, Ort und dein Beitrag sind für alle Mitglieder sichtbar. Dein Foto erscheint auch in E-Mails zu deinen Beiträgen.</p>
  </div><script src="/os/profilbild.js" defer></script>`
}

export async function profilPruefen({ort,beitrag='',foto}) {
  if (typeof ort!=='string' || !ort.trim() || ort.length>60) return {fehler:'Bitte gib deine Stadt oder Region an.'}
  if (typeof beitrag==='string') beitrag=beitrag.replaceAll('\r\n','\n')
  if (typeof beitrag!=='string' || beitrag.length>300) return {fehler:'Dein Beitrag darf höchstens 300 Zeichen lang sein.'}
  const bild=await fotoPruefen(foto)
  return bild.fehler?bild:{ort:ort.trim(),beitrag:beitrag.trim(),puffer:bild.puffer}
}

const erlaubt=['ort','foto','alterOrt','altesFoto','beitrag','alterBeitrag',...kontaktfelder.flatMap(k=>[k,'bisher-'+k])]

// Nur geänderte Felder vergleichen. Ein neues Foto und ein neuer Ort dürfen sich kreuzen.
export async function profilAenderung(req) {
  const felder=await profilFormular(req)
  const {ort,foto,alterOrt,altesFoto,beitrag,alterBeitrag}=Object.fromEntries(felder)
  const namen=[...felder.keys()]
  if (namen.some(k=>/^webseite/.test(k) && !kontaktfelder.includes(k))) return {fehler:'Du kannst höchstens zwei weitere Websites angeben.'}
  const kontakt=kontaktAenderung(Object.fromEntries(felder))
  if (kontakt.fehler) return kontakt
  if (new Set(namen).size!==namen.length || namen.some(k=>!erlaubt.includes(k)) ||
      (ort===undefined && beitrag===undefined && !foto && !kontakt.neu)) return {fehler:'Bitte prüfe deine Profilangaben.'}
  if (ort!==undefined && (!ort.trim() || ort.length>60 || typeof alterOrt!=='string')) {
    return {fehler:'Gib eine Stadt oder Region mit höchstens 60 Zeichen an.'}
  }
  const aenderung={ort:ort?.trim(),alterOrt,kontakt:kontakt.neu && kontakt}
  if (beitrag!==undefined) {
    const eingabe=beitrag.replaceAll('\r\n','\n')
    if (eingabe.length>300 || typeof alterBeitrag!=='string') return {fehler:'Bitte prüfe deinen Beitrag. Es sind bis zu 300 Zeichen möglich.'}
    aenderung.beitrag=eingabe.trim()
    aenderung.alterBeitrag=alterBeitrag.replaceAll('\r\n','\n')
  }
  if (foto!==undefined) {
    if (typeof altesFoto!=='string') return {fehler:'Bitte lade das Profil neu.'}
    const bild=await fotoPruefen(foto)
    if (bild.fehler) return bild
    aenderung.altesFoto=altesFoto
    aenderung.foto={id:randomBytes(8).toString('hex'),format:'image/jpeg',puffer:bild.puffer}
  }
  return aenderung
}

export function profilPasst(bisher,aenderung) {
  return (aenderung.ort===undefined || aenderung.alterOrt===(bisher.ort||'')) &&
    (aenderung.beitrag===undefined || aenderung.alterBeitrag===(bisher.beitrag||'')) &&
    (!aenderung.foto || aenderung.altesFoto===(bisher.foto||'')) &&
    (!aenderung.kontakt || kontaktPasst(bisher.kontakt,aenderung.kontakt))
}

export async function fotoPruefen(foto) {
  if (!foto?.size || foto.size>10*1024*1024) return {fehler:'Bitte wähle ein Profilbild mit höchstens 10 MB aus.'}
  try {
    const bild=sharp(Buffer.from(await foto.arrayBuffer()),{limitInputPixels:50000000})
    const {format}=await bild.metadata()
    if (!['jpeg','png','webp'].includes(format)) return {fehler:'Bitte wähle ein JPEG-, PNG- oder WebP-Bild.'}
    // Einheitliches Format ohne Metadaten oder Originaldateinamen.
    const puffer=await bild.rotate().resize(256,256).flatten({background:'#faf7ef'}).jpeg({quality:86}).toBuffer()
    return {puffer}
  } catch {
    return {fehler:'Das Profilbild konnte nicht gelesen werden. Bitte wähle ein anderes Bild.'}
  }
}
