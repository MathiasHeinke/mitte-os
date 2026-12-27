import { bearbeiten, eingabe, fordere } from './vorschlaege.mjs'

export const mitGit=z=>['einreichen','paket','quelle'].includes(z.aktion)

// Bei parallelen Änderungen Git nie unter einer Datenbanksperre ausführen.
// Neue Zweige dürfen nebeneinander entstehen. Bei einem zweiten Versuch
// gelten erneut alle Rechte und genau der vom Mitglied gelesene Vorgänger.
export async function ausfuehren(z,profil,lesen,speichern) {
  for(let i=0;i<4;i++) {
    const alt=await lesen()
    if(!alt?.aufgabe && z.aktion==='einstieg') return {zugriff:false}
    fordere(alt?.aufgabe,'Aufgabe nicht gefunden.',404)
    const neu=await bearbeiten({...alt,profil},z)
    if(!neu.verlauf || await speichern(alt,neu)) return neu.wert
  }
  fordere(false,'Weitere Änderungen sind eingegangen. Bitte neu laden.',409)
}

export function lokaleVorschlaege(db,inhalt,mitglieder) {
  db.exec(`CREATE TABLE IF NOT EXISTS vorschlag (
    aufgabe TEXT PRIMARY KEY, verlauf TEXT NOT NULL, paket TEXT, version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS aufgabenautor (aufgabe TEXT PRIMARY KEY, konto INTEGER NOT NULL)`)
  const merken=db.prepare('INSERT OR IGNORE INTO aufgabenautor VALUES(?,?)')
  const vorher=db.prepare('SELECT konto FROM aufgabenautor WHERE aufgabe=?')
  // Ältere lokale Aufgaben nur bei einer eindeutigen Kontozuordnung übernehmen.
  const namen=()=>new Map(mitglieder().filter(m=>m.status==='aktiv').map(m=>[m.konto,m.name]))
  const konten=namen()
  for(const a of inhalt()?.aufgaben??[]) {
    const zuordnung=[...konten].filter(([,name])=>name===a.erstelltVon)
    if(zuordnung.length===1) merken.run(a.id,zuordnung[0][0])
  }
  const holen=db.prepare('SELECT verlauf,version FROM vorschlag WHERE aufgabe=?')
  const bundle=db.prepare('SELECT paket FROM vorschlag WHERE aufgabe=?')
  const aendern=db.prepare(`UPDATE vorschlag SET verlauf=?,paket=COALESCE(?,paket),version=version+1
    WHERE aufgabe=? AND version=?`)
  const anlegen=db.prepare('INSERT OR IGNORE INTO vorschlag VALUES(?,?,?,1)')
  return {
    angelegt:(id,wer)=>merken.run(id,wer),
    async aufruf(roh,profil,gueltig,verbinden) {
      const z=eingabe(roh)
      const aufgabe=()=>inhalt()?.aufgaben?.find(a=>a.id===z.id)
      const pruefen=()=>fordere(gueltig(),'Bitte erneut anmelden.',401)
      const lesen=()=>{
        pruefen()
        const alt=holen.get(z.id)
        return {aufgabe:aufgabe(),autor:vorher.get(z.id)?.konto,namen:namen(),
          version:alt?.version,verlauf:alt&&JSON.parse(alt.verlauf),
          paket:mitGit(z)?bundle.get(z.id)?.paket:null}
      }
      const speichern=(alt,neu)=>{
        pruefen()
        const jetzt=aufgabe()
        fordere(jetzt && jetzt.titel===alt.aufgabe.titel && jetzt.inhalt===alt.aufgabe.inhalt,
          'Die Aufgabe wurde inzwischen geändert.',409)
        const wert=JSON.stringify(neu.verlauf)
        // Der private Entwurf und sein neuer Git-Bezug wechseln atomar.
        // Der Hook kommt nur vom lokalen Dienst, nie aus einem Request.
        db.exec('BEGIN IMMEDIATE')
        try {
          const r=alt.version?aendern.run(wert,neu.paket??null,z.id,alt.version):anlegen.run(z.id,wert,neu.paket??null)
          if(r.changes===1) verbinden?.(neu.wert)
          db.exec('COMMIT')
          return r.changes===1
        } catch(e) {db.exec('ROLLBACK');throw e}
      }
      const wert=await ausfuehren(z,profil,lesen,speichern)
      pruefen()
      return wert
    }
  }
}
