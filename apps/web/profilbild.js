{
  const wahl=document.querySelector('.fotowahl')
  const feld=wahl.querySelector('input')
  const vorschau=wahl.querySelector('img')
  const beschriftung=wahl.querySelector('strong')
  feld.addEventListener('change',()=>{
    if (vorschau.src) URL.revokeObjectURL(vorschau.src)
    const datei=feld.files[0]
    vorschau.hidden=true
    beschriftung.textContent='Profilbild auswählen'
    feld.setCustomValidity('')
    if (!datei) return
    const fehler=text=>{
      feld.setCustomValidity(text)
      feld.reportValidity()
    }
    if (datei.size>10*1024*1024) return fehler('Das Bild darf höchstens 10 MB groß sein.')
    vorschau.onerror=()=>fehler('Bitte wähle ein lesbares Bild aus.')
    vorschau.onload=()=>{
      vorschau.hidden=false
      beschriftung.textContent='Profilbild ändern'
    }
    vorschau.src=URL.createObjectURL(datei)
  })
}
