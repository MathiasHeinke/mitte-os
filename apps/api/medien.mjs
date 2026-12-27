import {fileTypeFromBuffer} from 'file-type'

export function medienart(format) {
  if (format==='application/pdf') return 'pdf'
  if (/^video\/(mp4|webm|quicktime)$/.test(format)) return 'video'
  if (/^image\/(png|gif|webp|jpeg|avif)$/.test(format)) return 'bild'
}

// Für beide Dienste gelten dieselben Dateitypen. PDFs brauchen auch einen
// abgeschlossenen Dokumentverweis. Die Vorschau zeichnet nur die Seiten.
export async function formatPasst(format,puffer) {
  if (!medienart(format)) return false
  if (format==='application/pdf' && (
    !/^%PDF-[12]\.\d/.test(puffer.subarray(0,8).toString('latin1')) ||
    !/startxref\s+\d+\s+%%EOF\s*$/.test(puffer.subarray(-1024).toString('latin1'))
  )) return false
  const typ=await fileTypeFromBuffer(puffer).catch(()=>null)
  return typ?.mime===format
}

// Safari fordert bei Videos oft erst einen kleinen Ausschnitt an.
export function mediumSenden(req,res,format,inhalt) {
  const daten=Buffer.from(inhalt)
  let status=200,teil=daten
  if (format==='application/pdf') {
    res.setHeader('Content-Disposition','attachment; filename="Dokument.pdf"')
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; sandbox")
  }
  res.setHeader('Accept-Ranges','bytes')
  const bereich=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'')
  if (bereich && (bereich[1] || bereich[2])) {
    const start=bereich[1]?Number(bereich[1]):Math.max(0,daten.length-Number(bereich[2]))
    const ende=bereich[1] && bereich[2]?Math.min(Number(bereich[2]),daten.length-1):daten.length-1
    if (start>ende) {
      res.writeHead(416,{'Content-Range':'bytes */'+daten.length})
      return res.end()
    }
    res.setHeader('Content-Range',`bytes ${start}-${ende}/${daten.length}`)
    teil=daten.subarray(start,ende+1)
    status=206
  }
  res.writeHead(status,{'Content-Type':format,'Content-Length':teil.length})
  res.end(teil)
}
