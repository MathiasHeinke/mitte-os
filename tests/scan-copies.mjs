import { auftrag } from '../apps/staging/virenpruefung.mjs'
import { beispielPdf } from './pdf.mjs'

// Harmlose Vorschau mit zwei Farben. Nur diese eine Bytefolge simuliert
// einen Fund. Umbenennen einer Datei beeinflusst das Ergebnis nicht.
export const freigabe=beispielPdf()
export const ablehnung=Buffer.from(freigabe.toString().replace('0.1 0.4 0.2','0.9 0.2 0.1'))

export function lokalePruefung() {
  const kopien=new Map()
  return auftrag({
    async send(befehl) {
      const {Key,Body,ChecksumSHA256}=befehl.input
      switch (befehl.constructor.name) {
        case 'PutObjectCommand':
          kopien.set(Key,{fund:Body.equals(ablehnung),bereit:Date.now()+850})
          return {ChecksumSHA256}
        case 'GetObjectTaggingCommand': {
          const kopie=kopien.get(Key)
          if (Date.now()<kopie.bereit) return {TagSet:[]}
          return {TagSet:[{Key:'GuardDutyMalwareScanStatus',Value:kopie.fund?'THREATS_FOUND':'NO_THREATS_FOUND'}]}
        }
        case 'DeleteObjectCommand':
          kopien.delete(Key)
          return {}
        default: throw new Error('Unbekannter Prüfschritt')
      }
    }
  },{Bucket:'lokale-pruefung'})
}
