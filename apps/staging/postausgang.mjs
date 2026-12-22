import { benachrichtigungsmail } from '../api/kontomails.mjs'

// Die Änderung und ihr Versandauftrag werden gemeinsam gespeichert.
// Ein Neustart darf bereits gespeicherte Aufträge nicht verlieren.
export function postausgang(pool,versand,ursprung) {
  let lauf,erneut
  async function leeren() {
    do {
      erneut=false
      const {rows}=await pool.query(`UPDATE mitte.hinweis h SET versuche=versuche+1, ab=now()+interval '3 minutes'
        WHERE id=(SELECT id FROM mitte.hinweis WHERE status='offen' AND ab<=now()
          ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING h.*,(SELECT mail FROM mitte.konto WHERE id=h.konto AND aktiv AND uid IS NOT NULL) AS mail`)
      const h=rows[0]
      if (!h) continue
      erneut=true
      let status='gesperrt'
      if (h.mail && versand.erlaubt(h.mail)) {
        try {
          const brief=benachrichtigungsmail(ursprung,h.art,h.ziel)
          await versand.senden(h.mail,brief.titel,brief.text,brief.html)
          status='versandt'
        } catch {
          status=h.versuche>=5?'fehlgeschlagen':'offen'
          console.error('E-Mail-Versuch fehlgeschlagen',h.id,h.versuche)
        }
      }
      await pool.query(`UPDATE mitte.hinweis SET status=$2,ab=now()+interval '30 seconds'*versuche
        WHERE id=$1 AND versuche=$3`,[h.id,status,h.versuche])
    } while (erneut)
  }
  return function anstossen() {
    erneut=true
    lauf??=leeren().catch(()=>console.error('Postausgang nicht erreichbar')).finally(()=>{lauf=null})
    return lauf
  }
}
