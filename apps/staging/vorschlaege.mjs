import { transaktion, sitzungPruefen } from './daten.mjs'
import { eingabe, fordere, lesend, werkzeuge } from '../api/vorschlaege.mjs'
import { ausfuehren, mitGit } from '../api/vorschlagsablage.mjs'
import { pruefe } from './regeln.mjs'
import { z } from 'zod'

export function vorschlaege(pool,profil,roh) {
  const b=eingabe(roh)
  const {id,aktion}=b
  if(profil.freigabe) {
    pruefe(profil.rechte.includes('mitte.vorschlaege') && Object.values(werkzeuge).includes(aktion),403)
    pruefe(lesend(aktion) || profil.rechte.includes('mitte.schreiben'),403)
  }
  pruefe(z.uuid().safeParse(id).success,404)
  const lesen=()=>transaktion(pool,async db=>{
    await sitzungPruefen(db,profil)
    if(aktion==='einstieg' && !(await db.query("SELECT to_regclass('mitte.vorschlag') AS t")).rows[0].t) return
    const {rows:[a]}=await db.query(`SELECT e.autor,e.inhalt,v.verlauf,v.version,
      CASE WHEN $2 THEN v.paket END AS paket FROM mitte.eintrag e
      LEFT JOIN mitte.vorschlag v ON v.aufgabe=e.id
      WHERE e.bereich='aufgaben' AND e.id=$1 AND e.empfang IS NULL`,[id,mitGit(b)])
    if(!a) return
    const v=a.verlauf
    // Auch nach einem Entzug bleibt die ursprüngliche Urheberschaft lesbar.
    const ids=new Set([profil.id,a.autor,...v?.mitglieder??[],...v?.fassungen.map(f=>f.autor)??[],
      ...v?.kommentare.map(k=>k.wer)??[],...v?.auswahl.map(k=>k.wer)??[]])
    if(b.mitglied) ids.add(b.mitglied)
    const {rows}=await db.query('SELECT id,name FROM mitte.konto WHERE aktiv AND name IS NOT NULL AND id=ANY($1::integer[])',[[...ids]])
    const namen=new Map(rows.map(k=>[k.id,k.name]))
    return {aufgabe:{...a.inhalt,id},autor:a.autor,namen,version:a.version,verlauf:v,paket:a.paket}
  })
  const speichern=(alt,neu)=>transaktion(pool,async db=>{
    const {rows:[a]}=await db.query(`SELECT inhalt FROM mitte.eintrag
      WHERE bereich='aufgaben' AND id=$1 AND autor=$2 AND empfang IS NULL FOR UPDATE`,[id,alt.autor])
    await sitzungPruefen(db,profil)
    fordere(a && a.inhalt.titel===alt.aufgabe.titel && a.inhalt.inhalt===alt.aufgabe.inhalt,
      'Die Aufgabe wurde inzwischen geändert.',409)
    const werte=[id,neu.verlauf,neu.paket??null]
    const ergebnis=alt.version?
      await db.query(`UPDATE mitte.vorschlag SET verlauf=$2,paket=COALESCE($3,paket),version=version+1
        WHERE aufgabe=$1 AND version=$4`,[...werte,alt.version]):
      await db.query(`INSERT INTO mitte.vorschlag(aufgabe,verlauf,paket) VALUES ($1,$2,$3)
        ON CONFLICT (aufgabe) DO NOTHING`,werte)
    return ergebnis.rowCount===1
  })
  return ausfuehren(b,profil,lesen,speichern)
}
