import sharp from 'sharp'
import { benachrichtigungsmail } from '../api/kontomails.mjs'
import { hinweismail } from '../api/hinweismail.mjs'
import { auszug } from '../api/mailinhalt.mjs'
import { rueckblickZustellen } from './rueckblick.mjs'
import { auswahl, sammelmail } from '../api/sammelmail.mjs'
import { sofortmail } from '../api/persoenlich.mjs'

// Nur das aktuelle Profilfoto verwenden. Keine öffentliche Bildadresse erzeugen.
// Für aufeinanderfolgende Empfänger reicht eine Verkleinerung pro Bild.
async function portraet(speicher,pfad,cache) {
  if (!pfad || !speicher) return
  if (cache.has(pfad)) return cache.get(pfad)
  try {
    const bild=await sharp(await speicher.lesen(pfad)).rotate().resize(88,88).jpeg({quality:82}).toBuffer()
    if (cache.size>=24) cache.delete(cache.keys().next().value)
    cache.set(pfad,bild)
    return bild
  } catch {
    // Bei einem fehlenden Bild zeigt die Mail die Initialen.
    return undefined
  }
}

// Text und Löschstatus aller betroffenen Kommentare aus demselben Stand lesen.
const bereiche={aufgabe:'aufgaben',frage:'fragen',wissen:'dokumente',feedback:'feedback'}
async function kommentareLesen(pool,ziele) {
  const liste=ziele.map(ziel=>{
    const [pfad,suche]=ziel.split('?'), [seite,id]=pfad.split('/')
    return {ziel,bereich:bereiche[seite],id,nr:Number(new URLSearchParams(suche).get('kommentar'))}
  }).filter(z=>z.bereich && z.nr)
  if (!liste.length) return new Map()
  const {rows}=await pool.query(`SELECT z.ziel, to_jsonb(e)->'geloescht' @> to_jsonb(z.nr) AS geloescht,
      coalesce(e.inhalt->'beitraege',e.inhalt->'kommentare')->(z.nr-1)->>'inhalt' AS inhalt
    FROM jsonb_to_recordset($1::jsonb) AS z(ziel text,bereich text,id uuid,nr int)
    JOIN mitte.eintrag e ON e.bereich=z.bereich AND e.id=z.id`,[JSON.stringify(liste)])
  return new Map(rows.map(k=>[k.ziel,k]))
}

export async function geloeschteZiele(pool,ziele) {
  const kommentare=await kommentareLesen(pool,ziele)
  return new Set(ziele.filter(ziel=>kommentare.get(ziel)?.geloescht))
}

// Einstellungen, Lesestand und Namen erst beim Versand lesen, denn dazwischen liegt bis zu eine halbe Stunde.
async function sammlungZustellen(pool,versand,ursprung,h) {
  const {rows:[empfang]}=await pool.query(`SELECT COALESCE(persoenlich,'{}'::jsonb) AS persoenlich
    FROM mitte.konto WHERE id=$1 AND mail=$2 AND aktiv AND uid IS NOT NULL`,[h.konto,h.mail])
  if (!empfang) return 'gesperrt'
  const {sammlung}=h.kontext
  const {rows}=await pool.query('SELECT id,name FROM mitte.konto WHERE aktiv AND uid IS NOT NULL AND id=ANY($1::int[])',
    [sammlung.ereignisse.map(e=>e.kontext.autor)])
  const {persoenlich}=empfang, namen=new Map(rows.map(k=>[k.id,k.name]))
  const offen=auswahl(sammlung,namen,art=>sofortmail(art,persoenlich),persoenlich||{})
  const kommentare=await kommentareLesen(pool,offen.ereignisse.map(e=>e.ziel))
  offen.ereignisse=offen.ereignisse.filter(e=>!kommentare.get(e.ziel)?.geloescht)
  if (!offen.ereignisse.length) return 'gesperrt'
  // Wer einen Kommentar korrigiert, soll nicht mit der früheren Fassung zitiert werden.
  for (const e of offen.ereignisse) {
    const inhalt=kommentare.get(e.ziel)?.inhalt
    if (inhalt) e.kontext={...e.kontext,...auszug(inhalt)}
  }
  // Bleibt nur eine Neuigkeit übrig, erhält genau sie die ausführliche Vorlage.
  if (offen.ereignisse.length===1 && !offen.weitere) return offen.ereignisse[0]
  const brief=sammelmail(ursprung,offen,namen)
  await versand.senden(h.mail,brief.titel,brief.text,brief.html,{hinweis:true})
  return 'versandt'
}

async function zustellen(pool,versand,ursprung,speicher,h,cache) {
  if (!h.mail || !versand.erlaubt(h.mail)) return 'gesperrt'
  if (h.art==='tagesrueckblick' || h.art==='wochenrueckblick') {
    return rueckblickZustellen(pool,versand,ursprung,h,pfad=>portraet(speicher,pfad,cache))
  }
  if (h.kontext?.sammlung) {
    const rest=await sammlungZustellen(pool,versand,ursprung,h)
    if (typeof rest==='string') return rest
    h={...h,...rest}
  }
  const kontext=h.kontext
  let brief,foto
  if (kontext) {
    const {rows:[person]}=await pool.query(`SELECT k.name,b.pfad FROM mitte.konto k
      LEFT JOIN mitte.eintrag p ON p.bereich='profil' AND p.autor=k.id
      LEFT JOIN mitte.bild b ON b.bereich=p.bereich AND b.eintrag=p.id AND b.id=p.inhalt->>'foto'
      WHERE k.aktiv AND k.uid IS NOT NULL AND k.id=$1`,[kontext.autor])
    if (!person) return 'gesperrt'
    foto=await portraet(speicher,person.pfad,cache)
    // Die Warteschlange enthält bei Direktnachrichten nur die Kennungen.
    // Empfänger und Vorschau auch bei einer Wiederholung frisch prüfen.
    const direkt=h.art==='direkt'
    const {rows:[empfang]}=await pool.query(`SELECT k.name,COALESCE(k.persoenlich->'mail','{}'::jsonb) AS einstellungen,k.persoenlich->'stumm' AS stumm,
      e.weitere IS NOT NULL AS gruppe,CASE WHEN k.mailvorschau IS NOT FALSE THEN e.inhalt->>'inhalt' END AS inhalt
      FROM mitte.konto k LEFT JOIN mitte.eintrag e ON e.bereich='nachrichten' AND e.id=$3
        AND (e.empfang=k.id OR k.id=ANY(e.weitere)) AND e.autor=$4
      WHERE k.id=$1 AND k.mail=$2 AND k.aktiv AND k.uid IS NOT NULL AND ($3::uuid IS NULL OR e.id IS NOT NULL)`,
      [h.konto,h.mail,direkt?kontext.nachricht:null,kontext.autor])
    if (!empfang || (direkt && !kontext.nachricht)) return 'gesperrt'
    if (!sofortmail(h.art,{mail:empfang.einstellungen})) return 'gesperrt'
    if (h.art==='antwort' && h.ziel.startsWith('frage/') && empfang.stumm?.includes(h.ziel.slice(6).split('?')[0])) return 'gesperrt'
    const daten={...kontext,name:person.name,foto}
    if ((await geloeschteZiele(pool,[kontext.sammelziel??h.ziel])).size) {
      // Eine Sammelmail kündigt noch frühere Erwähnungen an, zitiert aber den gelöschten Text nicht mehr.
      if (!(kontext.anzahl>1)) return 'gesperrt'
      delete daten.text
      delete daten.anhang
    }
    if (direkt) Object.assign(daten,{gruppe:empfang.gruppe},empfang.inhalt?auszug(empfang.inhalt):
      {text:'Du hast eine neue Nachricht. Öffne dein Gespräch in MITTE OS, um sie zu lesen.'})
    brief=hinweismail(ursprung,{...h,empfaenger:empfang.name},daten)
  } else {
    // Bereits vor der Umstellung gespeicherte Aufträge haben keinen Kontext.
    brief=benachrichtigungsmail(ursprung,h.art,h.ziel)
  }
  await versand.senden(h.mail,brief.titel,brief.text,brief.html,{hinweis:true,foto})
  return 'versandt'
}

// Die Änderung und ihr Versandauftrag werden gemeinsam gespeichert.
// Ein Neustart darf bereits gespeicherte Aufträge nicht verlieren.
export function postausgang(pool,versand,ursprung,speicher) {
  let lauf,erneut
  async function leeren() {
    const cache=new Map()
    do {
      erneut=false
      const {rows}=await pool.query(`UPDATE mitte.hinweis h SET versuche=versuche+1, ab=now()+interval '3 minutes'
        WHERE id=(SELECT id FROM mitte.hinweis WHERE status='offen' AND ab<=now()
          ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING h.*,(SELECT mail FROM mitte.konto WHERE id=h.konto AND aktiv AND uid IS NOT NULL) AS mail`)
      const h=rows[0]
      if (!h) continue
      erneut=true
      let status
      try {
        status=await zustellen(pool,versand,ursprung,speicher,h,cache)
      } catch {
        status=h.kontext?.wochenvorschau || h.versuche>=5?'fehlgeschlagen':'offen'
        console.error('E-Mail-Versuch fehlgeschlagen',h.id,h.versuche)
      }
      await pool.query(`UPDATE mitte.hinweis SET status=$2,ab=now()+interval '30 seconds'*versuche,
        kontext=CASE WHEN $2='offen' THEN kontext END
        WHERE id=$1 AND versuche=$3`,[h.id,status,h.versuche])
    } while (erneut)
  }
  function anstossen() {
    erneut=true
    lauf??=leeren().catch(()=>console.error('Postausgang nicht erreichbar')).finally(()=>{lauf=null})
    return lauf
  }
  anstossen.warten=()=>lauf
  return anstossen
}
