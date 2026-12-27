// Ausschließlich die noch aktiven Konten dieses Dienstes, kein Verlauf.
export function anwesenheit() {
  const aktiv=new Map()
  function entfernen(konto) {
    clearTimeout(aktiv.get(konto))
    aktiv.delete(konto)
  }
  function melden(konto) {
    entfernen(konto)
    const ablauf=setTimeout(()=>aktiv.delete(konto),5*60*1000)
    aktiv.set(konto,ablauf.unref())
  }
  return {melden,entfernen,liste:()=>[...aktiv.keys()].sort((a,b)=>a-b)}
}
