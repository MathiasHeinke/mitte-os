import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// Delivers the web export of apps/expo next to the existing web app. Everything
// that is not listed in `ported` keeps the previous interface.
const formats={
  '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg',
  '.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.ico':'image/x-icon','.json':'application/json'
}
const id='[A-Za-z0-9-]+'
const ported=new RegExp(`^/os/(?:start|konto|abgeschlossen|aufgaben(?:/(?:meine|mithelfen|offen|alle))?|aufgabe/${id}|` +
  `fragen(?:/vorstellungen)?|frage/${id}|nachrichten(?:/(?:neu|(?:mitglied|gruppe|runde)-[^/]+))?|mitglieder(?:/\\d+)?)?/?$`)

/** The desktop apps rely on the previous interface for badges, notifications and calls. */
export const isDesktopApp=(userAgent='')=>
  userAgent.includes('Electron/') || (userAgent.includes('AppleWebKit/') && !/ (?:Safari|Chrome|CriOS|FxiOS)\//.test(userAgent))

/** Decides by address, query and browser which interface answers. */
export function isPorted(path,search='',userAgent='') {
  if (isDesktopApp(userAgent)) return false
  // Polls are still created with the form of the previous interface.
  if (path==='/os/frage/neu' && new URLSearchParams(search).has('abstimmung')) return false
  return ported.test(path)
}

// React Native Web and Reanimated create an empty <style> element and fill it through
// the CSSOM. The policy has to allow exactly this empty element, inline styles stay blocked.
const emptyStyle=`'sha256-${createHash('sha256').update('').digest('base64')}'`
export const allowEmptyStyle=policy=>policy.replace(/style-src 'self'/,`style-src 'self' ${emptyStyle}`)

const defaultExport=fileURLToPath(new URL('../expo/dist/',import.meta.url))

/** Returns null while the switch is off. A missing export stops the start instead of showing an empty page. */
export function expoWeb(env=process.env,folder=defaultExport) {
  if (env.MITTE_WEB!=='expo') return null
  if (!existsSync(join(folder,'index.html'))) {
    throw new Error('MITTE_WEB=expo ist gesetzt, aber der Webexport fehlt. Zuerst in apps/expo „npm run export:web“ ausführen.')
  }
  const files=new Map()
  for (const entry of readdirSync(folder,{recursive:true,withFileTypes:true})) {
    const file=join(entry.parentPath,entry.name)
    const format=formats[extname(entry.name)]
    if (!entry.isFile() || !format || entry.name==='metadata.json') continue
    files.set('/os/'+relative(folder,file).split(sep).join('/'),{content:readFileSync(file),format})
  }
  const document=readFileSync(join(folder,'index.html'),'utf8')
  return {
    /** Only files of the export. Their names contain a hash of the content. */
    file(path) {
      if (!path.startsWith('/os/_expo/') && !path.startsWith('/os/assets/')) return null
      try { return files.get(decodeURIComponent(path)) ?? null } catch { return null }
    },
    page:(path,search,userAgent)=>isPorted(path,search,userAgent)?document:null
  }
}
