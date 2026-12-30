import {pruefe} from './regeln.mjs'

// Bei geändertem Wortlaut eine neue Fassung verwenden und die vorige im Versionsverlauf erhalten.
export const fassung='2026-12-30'
export const wortlaut='Ich willige ausdrücklich ein, dass MITTE meine eigenen politischen Meinungen, die ich in Beiträgen und Abstimmungen angebe, für die interne Diskussion und Abstimmung speichert und im jeweiligen Teilnehmerkreis zeigt. Das umfasst keine Weitergabe an externe KI-Anbieter.'

export function wirksam(entscheidung) {
  return entscheidung?.aktiv===true && entscheidung.fassung===fassung
}

// Die Zustimmung bezieht sich auf das angemeldete Konto, nie auf einen
// einzelnen Schreibbefehl. Auch ältere Clients dürfen sie nicht ersetzen.
export async function zugangPruefen(db,profil) {
  const {rows:[konto]}=await db.query("SELECT teilnahme->'meinungen'->-1 AS letzte FROM mitte.konto WHERE id=$1 FOR SHARE",[profil.id])
  pruefe(wirksam(konto?.letzte),412)
}
