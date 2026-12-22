// Safari fordert bei Videos oft erst einen kleinen Ausschnitt an.
export function mediumSenden(req,res,format,inhalt) {
  const daten=Buffer.from(inhalt)
  let status=200,teil=daten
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
