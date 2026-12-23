import { randomBytes } from 'node:crypto'
import { sitzungPruefen, transaktion } from './daten.mjs'
import { pruefe } from './regeln.mjs'

// Nur das angemeldete Mitglied kann den eigenen Link abrufen oder ersetzen.
export async function eigenerLink(pool,profil,ursprung,ersetzen) {
  return transaktion(pool,async db=>{
    const konto=await db.query(`SELECT id FROM mitte.konto WHERE id=$1 AND generation=$2
      AND aktiv AND uid IS NOT NULL FOR UPDATE`,[profil.id,profil.generation])
    pruefe(konto.rowCount,401)
    await sitzungPruefen(db,profil)
    if (ersetzen!==null) {
      // Das Löschen entwertet auch begonnene Anmeldungen. Ein alter Tab darf keinen neuen Link ersetzen.
      const geloescht=await db.query('DELETE FROM mitte.einladungslink WHERE konto=$1 AND schluessel=$2',[profil.id,ersetzen])
      pruefe(geloescht.rowCount,409)
    }
    const vorhanden=await db.query('SELECT schluessel FROM mitte.einladungslink WHERE konto=$1',[profil.id])
    const schluessel=vorhanden.rows[0]?.schluessel || randomBytes(24).toString('base64url')
    if (!vorhanden.rowCount) {
      await db.query('INSERT INTO mitte.einladungslink(konto,schluessel) VALUES ($1,$2)',[profil.id,schluessel])
    }
    const {rows}=await db.query(`SELECT k.name, e.name AS von FROM mitte.konto k
      JOIN mitte.konto e ON k.eingeladen_von=e.id
      WHERE k.aktiv AND k.uid IS NOT NULL AND ($2 OR e.id=$1) ORDER BY k.id DESC`,[profil.id,profil.verwaltung])
    return {link:ursprung+'/einladung#'+schluessel,einladungen:rows}
  })
}

export async function absender(db,link) {
  if (!/^[\w-]{32}$/.test(link)) return null
  const {rows}=await db.query(`SELECT k.id,k.name FROM mitte.einladungslink l JOIN mitte.konto k ON k.id=l.konto
    WHERE l.schluessel=$1 AND k.aktiv AND k.uid IS NOT NULL`,[link])
  return rows[0]
}

// Erst nach der Bestätigung der E-Mail-Adresse darf ein neues Konto entstehen.
export async function linkcodeSenden(pool,link,mail,wert,senden) {
  return transaktion(pool,async db=>{
    await db.query('DELETE FROM mitte.linkcode WHERE bis<=now()')
    const r=await db.query(`INSERT INTO mitte.linkcode AS c(mail,einlader,wert,bis)
      SELECT $1,l.konto,$3,now()+interval '10 minutes' FROM mitte.einladungslink l
      JOIN mitte.konto k ON k.id=l.konto WHERE l.schluessel=$2 AND k.aktiv AND k.uid IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM mitte.konto WHERE mail=$1 AND (uid IS NOT NULL OR NOT aktiv OR verwaltung))
      ON CONFLICT(mail,einlader) DO UPDATE SET wert=$3,bis=excluded.bis,versuche=0,geprueft=false
      WHERE c.bis<now()+interval '9 minutes'`,[mail,link,wert])
    if (r.rowCount) await senden()
  })
}

export async function linkcodePruefen(db,link,mail,wert,nachweis) {
  const {rows}=await db.query(`UPDATE mitte.linkcode c SET versuche=versuche+1
    FROM mitte.einladungslink l JOIN mitte.konto k ON l.konto=k.id
    WHERE c.mail=$1 AND c.einlader=l.konto AND l.schluessel=$2 AND k.aktiv
    AND NOT c.geprueft AND c.bis>now() AND c.versuche<5 RETURNING c.wert=$3 AS passt,c.einlader`,[mail,link,wert])
  if (!rows[0]?.passt) return false
  await db.query(`UPDATE mitte.linkcode SET geprueft=true,wert=$3,bis=now()+interval '10 minutes'
    WHERE mail=$1 AND einlader=$2`,[mail,rows[0].einlader,nachweis])
  return true
}

export async function linkAnnehmen(db,mail,einlader,nachweis) {
  // Linkwechsel und Sperren verwenden dieselbe Kontosperre wie die letzte Prüfung.
  const aktiv=await db.query('SELECT id FROM mitte.konto WHERE id=$1 AND aktiv AND uid IS NOT NULL FOR SHARE',[einlader])
  if (!aktiv.rowCount) return null
  const beleg=await db.query(`DELETE FROM mitte.linkcode WHERE mail=$1 AND einlader=$2
    AND geprueft AND wert=$3 AND bis>now()`,[mail,einlader,nachweis])
  if (!beleg.rowCount) return null
  // Eine noch offene Mail-Einladung darf auch per Link angenommen werden.
  const {rows}=await db.query(`INSERT INTO mitte.konto AS k(mail,eingeladen_von,eingeladen_am)
    VALUES ($1,$2,now()) ON CONFLICT(mail) DO UPDATE SET eingeladen_von=$2,eingeladen_am=now()
    WHERE k.uid IS NULL AND k.aktiv AND NOT k.verwaltung RETURNING id,uid`,[mail,einlader])
  if (!rows.length) return null
  await db.query('DELETE FROM mitte.einmal WHERE konto=$1',[rows[0].id])
  await db.query("INSERT INTO mitte.protokoll(konto,aktion,ziel) VALUES($1,'einladungslink',$2)",[einlader,String(rows[0].id)])
  return rows[0]
}
