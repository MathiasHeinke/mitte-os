// Browser und Server verwenden dieselbe Frist in Sekunden.
export const sitzungsdauer = 31 * 24 * 60 * 60
export const abmeldepfad=/^\/api\/sitzungen\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\/beenden$/
export const passkeypfad=/^\/api\/passkeys\/(?:([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\/(benennen|entfernen)|(pruefung|bestaetigen|vorbereiten|einrichten))$/

// Nur grobe Kategorien speichern. Die Angabe dient der Orientierung, nie der Anmeldung.
export function geraet(angabe='') {
  const system=/iPhone|iPod/.test(angabe)?'iPhone':/iPad/.test(angabe)?'iPad':
    /Android/.test(angabe)?'Android':/Windows/.test(angabe)?'Windows':
    /Macintosh/.test(angabe)?'macOS':/CrOS/.test(angabe)?'ChromeOS':/Linux/.test(angabe)?'Linux':''
  const browser=/Edg(e|A|iOS)?\//.test(angabe)?'Edge':/Firefox|FxiOS/.test(angabe)?'Firefox':
    /Chrome|CriOS/.test(angabe)?'Chrome':/Safari/.test(angabe)?'Safari':''
  return [browser,system].filter(Boolean).join(' auf ') || 'Unbekanntes Gerät'
}
