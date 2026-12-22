import sharp from 'sharp'

// Nur die Registrierung akzeptiert Dateien. Auch ohne JavaScript bleibt das Formular nutzbar.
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
    <p>Bild, Ort und dein Beitrag sind für alle Mitglieder sichtbar.</p>
  </div><script src="/os/profilbild.js" defer></script>`
}

export async function profilPruefen({ort,beitrag='',foto}) {
  if (typeof ort!=='string' || !ort.trim() || ort.length>60) return {fehler:'Bitte gib deine Stadt oder Region an.'}
  if (typeof beitrag==='string') beitrag=beitrag.replaceAll('\r\n','\n')
  if (typeof beitrag!=='string' || beitrag.length>300) return {fehler:'Dein Beitrag darf höchstens 300 Zeichen lang sein.'}
  if (!foto?.size || foto.size>10*1024*1024) return {fehler:'Bitte wähle ein Profilbild mit höchstens 10 MB aus.'}
  try {
    const bild=sharp(Buffer.from(await foto.arrayBuffer()),{limitInputPixels:50000000})
    const {format}=await bild.metadata()
    if (!['jpeg','png','webp'].includes(format)) return {fehler:'Bitte wähle ein JPEG-, PNG- oder WebP-Bild.'}
    // Einheitliches Format ohne Metadaten oder Originaldateinamen.
    const puffer=await bild.rotate().resize(256,256).flatten({background:'#faf7ef'}).jpeg({quality:86}).toBuffer()
    return {ort:ort.trim(),beitrag:beitrag.trim(),puffer}
  } catch {
    return {fehler:'Das Profilbild konnte nicht gelesen werden. Bitte wähle ein anderes Bild.'}
  }
}
