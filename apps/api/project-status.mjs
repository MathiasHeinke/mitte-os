// Die bisherigen Statuswerte 0 bis 3 bleiben für bestehende Projekte unverändert.
export const geplant=4

export function projektstatusGueltig(p,alt,daten) {
  if (!Number.isInteger(p.phase) || p.phase<0 || p.phase>geplant) return false
  if (p.phase===geplant) return true
  // Auch ältere Projekte ohne Zuständigkeit dürfen ihre Beschreibung behalten und ändern.
  if (alt && p.phase===alt.phase && p.team===alt.team && p.person===alt.person) return true
  return Boolean(p.team && p.person && daten.teams.some(t=>t.id===p.team) &&
    daten.konten.some(k=>k.name===p.person && k.status==='aktiv'))
}
