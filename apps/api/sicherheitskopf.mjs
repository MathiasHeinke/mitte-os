// Nur die Bilder in E-Mails und öffentlichen Linkvorschauen dürfen andere Seiten einbetten.
const vorschauBilder=new Set(['/medien/favicon.png','/medien/mitte-os.png','/medien/mitte.png','/bibliothek/begegnung.webp'])
const regeln="default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'; img-src 'self' data: blob:; media-src 'self' blob:"

export function sicherheitskopf(antwort,pfad,https=false) {
  if (https) antwort.setHeader('Strict-Transport-Security','max-age=31536000')
  antwort.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()')
  antwort.setHeader('Cross-Origin-Opener-Policy','same-origin')
  antwort.setHeader('Cross-Origin-Resource-Policy',vorschauBilder.has(pfad)?'cross-origin':'same-origin')
  antwort.setHeader('X-Frame-Options','DENY')
  antwort.setHeader('X-Content-Type-Options','nosniff')
  antwort.setHeader('Referrer-Policy','same-origin')
  if (['/','/index.html','/updates/','/updates/index.html'].includes(pfad)) videoseite(antwort,pfad==='/')
  else antwort.setHeader('Content-Security-Policy',regeln+"; style-src 'self'")
}

// Der Arbeitsbereich kann den Changelog von jeder Unterseite aus ohne Neuladen öffnen.
export function videoseite(antwort,startseite=false,ursprung='') {
  const skript=startseite?"; script-src 'self' 'sha256-BGG1u/6QeCwnMxXU3GnThZw4jYPEPvUC4mUNAyWRTR0='":''
  const probe=ursprung?' '+new URL(ursprung).origin+'/api/vorschau/':''
  antwort.setHeader('Content-Security-Policy',regeln+"; style-src 'self'; frame-src https://www.youtube-nocookie.com/embed/"+probe+skript)
}

// Nur die unveränderte HTML-Mail braucht eingebettete Stile. Skripte bleiben dort gesperrt.
export function mailvorschau(antwort) {
  antwort.setHeader('Content-Security-Policy',regeln+"; style-src 'self' 'unsafe-inline'; script-src 'none'")
}
