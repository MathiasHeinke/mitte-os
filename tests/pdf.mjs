// Zwei einfache Testseiten ohne fremde Dateien oder Netzwerkzugriff.
export function beispielPdf() {
  const objekte=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    ...[5,6].map(n=>'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents '+n+' 0 R /Resources << >> >>'),
    ...['0.1 0.4 0.2','0.9 0.4 0.1'].map(farbe=>{
      const befehl=farbe+' rg 20 20 260 160 re f\n'
      return '<< /Length '+befehl.length+' >>\nstream\n'+befehl+'endstream'
    })
  ]
  let inhalt='%PDF-1.7\n',tabelle='xref\n0 7\n0000000000 65535 f \n'
  objekte.forEach((objekt,i)=>{
    tabelle+=String(inhalt.length).padStart(10,'0')+' 00000 n \n'
    inhalt+=(i+1)+' 0 obj\n'+objekt+'\nendobj\n'
  })
  return Buffer.from(inhalt+tabelle+'trailer\n<< /Root 1 0 R /Size 7 >>\nstartxref\n'+inhalt.length+'\n%%EOF\n')
}
