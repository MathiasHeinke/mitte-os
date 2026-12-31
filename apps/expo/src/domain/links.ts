const portedAreas = new Set([
  'start', 'aufgaben', 'aufgabe', 'fragen', 'frage', 'abgeschlossen', 'nachrichten', 'mitglieder', 'konto'
])
/** Below these areas only some pages exist in this app. */
const webOnly = [
  /^mitglieder\/(?!\d+([?#]|$))./, /^konto\/./, /^aufgaben\/(?!(meine|mithelfen|offen|alle)([?#]|$))./,
  /^fragen\/(?!vorstellungen([?#]|$))./, /^abgeschlossen\/./, /^frage\/neu\?.*abstimmung/
]

export type LinkTarget = { kind: 'app'; path: string } | { kind: 'web'; path: string } | { kind: 'external'; url: string }

/** Decides whether a link opens a screen of this app, a page of the existing web app or another website. */
export function resolveLink(href: string, origin = 'https://mitte.de'): LinkTarget | null {
  let path = href
  if (href.startsWith(`${origin}/`)) path = href.slice(origin.length)
  if (/^(https?:\/\/|mailto:)/i.test(path)) return { kind: 'external', url: path }
  if (!path.startsWith('/os/')) return null
  const inside = path.slice('/os/'.length)
  const area = inside.split(/[/?#]/)[0] ?? ''
  if (!portedAreas.has(area) || webOnly.some(pattern => pattern.test(inside))) return { kind: 'web', path }
  return { kind: 'app', path: `/${inside}` }
}
