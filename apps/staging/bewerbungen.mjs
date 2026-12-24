import { z } from 'zod'
import { sitzungPruefen, transaktion } from './daten.mjs'
import { pruefe } from './regeln.mjs'
import { adresse } from './zugang.mjs'

// Die einzige Stelle, die festlegt, wer Bewerbungen sehen und bearbeiten darf.
function berechtigt(profil) { pruefe(profil.verwaltung,403) }

const id=z.number().int().positive().max(2147483647)
const mehrzeilig=grenze=>z.string().trim().max(grenze)
const notiz=mehrzeilig(5000)
const heute=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'})
const befehl=z.discriminatedUnion('aktion',[
  z.strictObject({aktion:z.literal('eingang'),name:z.string().trim().min(1).max(100),mail:adresse,
    inhalt:mehrzeilig(20000).min(1),eingang:z.iso.date().refine(tag=>tag<=heute())}),
  z.strictObject({aktion:z.enum(['rueckfrage','antwort']),id,notiz:notiz.min(1)}),
  z.strictObject({aktion:z.enum(['zusage','absage']),id,notiz:notiz.default('')}),
  z.strictObject({aktion:z.enum(['pruefung','oeffnen','einladung','loeschen']),id})
])
// Jeder Wechsel ist eine Handlung der Verwaltung. Kriterien kennt der Dienst nicht.
const wechsel={
  pruefung:{von:['eingegangen'],nach:'pruefung'},
  rueckfrage:{von:['pruefung'],nach:'rueckfrage'},
  antwort:{von:['rueckfrage'],nach:'pruefung'},
  zusage:{von:['pruefung','rueckfrage'],nach:'zugesagt'},
  absage:{von:['pruefung','rueckfrage'],nach:'abgesagt'},
  oeffnen:{von:['zugesagt','abgesagt'],nach:'pruefung'}
}

// Als Text, sonst verschiebt die Zeitzone das Eingangsdatum um einen Tag.
const felder=`b.id,b.name,b.mail,b.eingang::text AS eingang,b.zustand,
  b.konto IS NOT NULL AS eingeladen,k.uid IS NOT NULL AS beigetreten`

export function bewerbungen(pool,einladen,post) {
  const festhalten=(db,profil,bewerbung,aktion,notiz='')=>db.query(
    'INSERT INTO mitte.bewerbungsverlauf(bewerbung,konto,aktion,notiz) VALUES($1,$2,$3,$4)',[bewerbung,profil.id,aktion,notiz])

  async function liste(profil) {
    berechtigt(profil)
    return (await pool.query(`SELECT ${felder} FROM mitte.bewerbung b LEFT JOIN mitte.konto k ON k.id=b.konto
      ORDER BY b.eingang DESC,b.id DESC`)).rows
  }
  async function einzeln(profil,wert) {
    berechtigt(profil)
    const nummer=id.parse(Number(wert))
    const {rows:[bewerbung]}=await pool.query(`SELECT ${felder},b.inhalt,b.profil FROM mitte.bewerbung b
      LEFT JOIN mitte.konto k ON k.id=b.konto WHERE b.id=$1`,[nummer])
    pruefe(bewerbung,404)
    const {rows}=await pool.query(`SELECT v.zeit,v.aktion,v.notiz,k.name AS person FROM mitte.bewerbungsverlauf v
      LEFT JOIN mitte.konto k ON k.id=v.konto WHERE v.bewerbung=$1 ORDER BY v.id`,[nummer])
    return {...bewerbung,direkt:post.direkt,verlauf:rows.map(v=>({...v,person:v.person??bewerbung.name}))}
  }

  async function einladungSenden(profil,nummer) {
    const {rows:[bewerbung]}=await pool.query('SELECT mail,zustand FROM mitte.bewerbung WHERE id=$1',[nummer])
    pruefe(bewerbung,404)
    pruefe(bewerbung.zustand==='zugesagt',409)
    // Einladung und Verlauf gelten gemeinsam. Scheitert der Versand, bleibt beides aus.
    await einladen(profil,bewerbung.mail,async (db,konto)=>{
      const r=await db.query("UPDATE mitte.bewerbung SET konto=$2 WHERE id=$1 AND zustand='zugesagt'",[nummer,konto])
      pruefe(r.rowCount,409)
      await festhalten(db,profil,nummer,'einladung')
      if (post.direkt) return post.weg(db,nummer)
    })
  }

  async function ausfuehren(profil,wert) {
    berechtigt(profil)
    if (wert?.aktion==='senden') return post.senden(profil,wert)
    const b=befehl.parse(wert)
    if (b.aktion==='einladung') {
      await einladungSenden(profil,b.id)
      return {id:b.id}
    }
    return transaktion(pool,async db=>{
      await sitzungPruefen(db,profil)
      if (b.aktion==='eingang') {
        const {rows:[neu]}=await db.query(`INSERT INTO mitte.bewerbung(name,mail,inhalt,eingang) VALUES($1,$2,$3,$4)
          RETURNING id`,[b.name,b.mail,b.inhalt,b.eingang])
        await festhalten(db,profil,neu.id,'eingang')
        return neu
      }
      if (b.aktion==='loeschen') {
        pruefe((await db.query('DELETE FROM mitte.bewerbung WHERE id=$1',[b.id])).rowCount,404)
        // Nur die Nummer bleibt als Nachweis, keine Angaben zur Person.
        await db.query("INSERT INTO mitte.protokoll(konto,aktion,ziel) VALUES($1,'bewerbung-loeschen',$2)",[profil.id,String(b.id)])
        return {id:b.id}
      }
      const {rows:[alt]}=await db.query('SELECT zustand,konto FROM mitte.bewerbung WHERE id=$1 FOR UPDATE',[b.id])
      pruefe(alt,404)
      const {von,nach}=wechsel[b.aktion]
      // Nach dem Versand der Einladung steht die Entscheidung fest.
      pruefe(von.includes(alt.zustand) && !alt.konto,409)
      await db.query('UPDATE mitte.bewerbung SET zustand=$2 WHERE id=$1',[b.id,nach])
      await festhalten(db,profil,b.id,b.aktion,b.notiz)
      return {id:b.id}
    })
  }
  return {liste,einzeln,ausfuehren}
}
