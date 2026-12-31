import {createHash} from 'node:crypto'
import {sammelarten,sammelminuten,sammeln} from '../api/sammelmail.mjs'

// Eine neue Diskussion erreicht die ganze Gruppe. Pro Person zählen dafür höchstens
// drei Themen pro Stunde, unabhängig vom Kontingent für einzelne Benachrichtigungen.
// Die Sperre auf mitte.stand gilt für die Prüfung und alle Empfänger gemeinsam.
export async function diskussionPlanen(db,{ziel,kontext,konten,versand},mitPlan) {
  if (!mitPlan || !versand.includes(true)) {
    return db.query(`INSERT INTO mitte.hinweis(konto,art,ziel)
      SELECT konto,'diskussion',$2 FROM unnest($1::int[]) AS k(konto)`,[konten,ziel])
  }
  await db.query(`WITH grenze AS (
      SELECT count(DISTINCT ziel)<3 AS frei FROM mitte.hinweis
      WHERE ausloeser=$1 AND art='diskussion' AND zeit>now()-interval '1 hour'
    )
    INSERT INTO mitte.hinweis(konto,art,ziel,status,kontext,ausloeser)
    SELECT konto,'diskussion',$2,CASE WHEN senden AND frei THEN 'offen' ELSE 'vorschau' END,
      CASE WHEN senden AND frei THEN $3::jsonb END,CASE WHEN senden AND frei THEN $1::integer END
    FROM unnest($4::int[],$5::boolean[]) AS k(konto,senden) CROSS JOIN grenze`,
    [kontext.autor,ziel,kontext,konten,versand])
}

async function kontingentVoll(db,autor) {
  const {rows:[{voll}]}=await db.query(`SELECT count(*)>=100 AS voll FROM mitte.hinweis
    WHERE ausloeser=$1 AND art<>'diskussion' AND zeit>now()-interval '1 hour'`,[autor])
  return voll
}

// Antworten und Änderungen über alle Themen einer Person bündeln. Die erste Mail geht
// sofort raus, danach höchstens eine pro Zeitraum. Auch nach einer Sammelmail läuft
// er weiter. Erst nach einer ruhigen Phase kommt die nächste Neuigkeit wieder sofort.
async function austauschPlanen(db,{konto,art,ziel,kontext},einzeln) {
  const {rows:[fenster]}=await db.query(`SELECT id,sammeln_bis::text AS ende,kontext->'sammlung' AS sammlung
    FROM mitte.hinweis WHERE konto=$1 AND art=ANY($2) AND gespraech='austausch' AND sammeln_bis>now()
    ORDER BY id DESC LIMIT 1 FOR UPDATE`,[konto,sammelarten])
  if (fenster?.sammlung) {
    const r=await db.query(`UPDATE mitte.hinweis SET kontext=jsonb_set(kontext,'{sammlung}',$2::jsonb)
      WHERE id=$1 AND status='offen' AND versuche=0`,[fenster.id,JSON.stringify(sammeln(fenster.sammlung,{art,ziel,kontext}))])
    if (r.rowCount) return einzeln(false)
  }
  if (await kontingentVoll(db,kontext.autor)) return einzeln(false)
  await db.query(`INSERT INTO mitte.hinweis(konto,art,ziel,status,kontext,ausloeser,gespraech,sammeln_bis,ab)
    VALUES($1,$2,$3,'offen',$4,$5,'austausch',coalesce($6::timestamptz,now())+$7*interval '1 minute',coalesce($6::timestamptz,now()))`,
    [konto,art,ziel,fenster?{...kontext,sammlung:sammeln(null,{art,ziel,kontext})}:kontext,kontext.autor,fenster?.ende??null,sammelminuten])
}

// Wird innerhalb der durch mitte.stand serialisierten Änderung aufgerufen.
export async function hinweisPlanen(db,{konto,art,ziel,kontext},senden,mitPlan) {
  const einzeln=aktiv=>db.query('INSERT INTO mitte.hinweis(konto,art,ziel,status,kontext) VALUES($1,$2,$3,$4,$5)',
    [konto,art,ziel,aktiv?'offen':'vorschau',aktiv?kontext:null])
  if (!senden || !mitPlan) return einzeln(senden)
  if (sammelarten.includes(art)) return austauschPlanen(db,{konto,art,ziel,kontext},einzeln)
  let gespraech=null
  if (art==='erwaehnung') gespraech=ziel.split('?')[0]
  if (art==='direkt') {
    const {rows:[m]}=await db.query(`SELECT autor,empfang,weitere FROM mitte.eintrag
      WHERE bereich='nachrichten' AND id=$1 AND autor=$2 AND (empfang=$3 OR $3=ANY(weitere))`,
      [kontext.nachricht,kontext.autor,konto])
    if (!m) return einzeln(false)
    const gruppe=[m.autor,m.empfang,...(m.weitere||[])].sort((a,b)=>a-b).join(',')
    gespraech=createHash('sha256').update(gruppe).digest('hex')
  }
  let bis=null
  if (gespraech) {
    // Die erste Mail geht sofort raus. Nur den noch unversendeten Sammelauftrag
    // aktualisieren, nie einen bereits laufenden Versand oder einen Wiederholungsversuch.
    const {rows:[fenster]}=await db.query(`SELECT id,sammeln_bis::text AS ende,kontext ? 'anzahl' AS gebuendelt
      FROM mitte.hinweis WHERE konto=$1 AND art=$2 AND gespraech=$3 AND sammeln_bis>now()
      ORDER BY id DESC LIMIT 1 FOR UPDATE`,[konto,art,gespraech])
    bis=fenster?.ende
    if (fenster?.gebuendelt) {
      const r=await db.query(`UPDATE mitte.hinweis SET kontext=$2::jsonb ||
        jsonb_build_object('anzahl',(kontext->>'anzahl')::integer+1,'sammelziel',$3::text)
        WHERE id=$1 AND status='offen' AND versuche=0`,[fenster.id,kontext,ziel])
      if (r.rowCount) return einzeln(false)
    }
  }
  if (await kontingentVoll(db,kontext.autor)) return einzeln(false)
  await db.query(`INSERT INTO mitte.hinweis(konto,art,ziel,status,kontext,ausloeser,gespraech,sammeln_bis,ab)
    VALUES($1,$2,$3,'offen',$4,$5,$6,CASE WHEN $6::text IS NOT NULL THEN
      coalesce($7::timestamptz,now()+interval '5 minutes') END,coalesce($7::timestamptz,now()))`,
    [konto,art,ziel,bis?{...kontext,anzahl:1}:kontext,kontext.autor,gespraech,bis??null])
}
