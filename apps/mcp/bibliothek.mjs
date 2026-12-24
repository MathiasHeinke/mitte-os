import { readFile } from 'node:fs/promises'
import { Hinweis } from './sitzung.mjs'
import { schlicht } from './darstellung.mjs'

const quellen='https://raw.githubusercontent.com/christianreber/mitte.de/main/bibliothek/quellen.json'
const kopie=new URL('../../quellen/mitte.de/bibliothek/quellen.json',import.meta.url)
const statistik='https://mitte.de/statistik/aufrufe.csv'
const vorschlag='https://github.com/christianreber/mitte.de/issues/new'

export function bibliothek(holen=fetch) {
  let merken=null
  const text=async url=>{
    const antwort=await holen(url,{signal:AbortSignal.timeout(15000)})
    if (!antwort.ok) throw new Error('Status '+antwort.status)
    return antwort.text()
  }
  async function laden() {
    if (merken?.bis>Date.now()) return merken
    try { merken={liste:JSON.parse(await text(quellen)),bis:Date.now()+3600000} } catch {
      // Ohne Netz hilft die mitgelieferte Fassung. Sie kann älter sein.
      const lokal=await readFile(kopie,'utf8').catch(()=>{ throw new Hinweis('Die Bibliothek ist gerade nicht erreichbar.') })
      merken={liste:JSON.parse(lokal),bis:Date.now()+60000,hinweis:'Offline-Fassung aus dem Repository, vielleicht nicht aktuell.'}
    }
    return merken
  }
  return {
    async suchen({suche='',thema,format,sprache,ab=0,anzahl=15}) {
      const {liste,hinweis}=await laden(), worte=schlicht(suche).split(/\s+/).filter(Boolean)
      const treffer=liste.filter(q=>(!thema || q.themen.includes(schlicht(thema))) && (!format || schlicht(q.format)===schlicht(format)) &&
        (!sprache || schlicht(q.sprache)===schlicht(sprache)) &&
        worte.every(w=>schlicht([q.titel,q.quelle,q.einordnung,q.format,...q.themen].join('\n')).includes(w)))
      const werte=feld=>[...new Set(liste.flatMap(q=>q[feld]))].sort()
      return {gesamt:treffer.length,hinweis,eintraege:treffer.slice(ab,ab+anzahl).map(({titel,quelle,sprache,format,themen,einordnung,datum,url,fundstelle,zweitlink})=>
        ({titel,quelle,sprache,format,themen,einordnung,datum,url,fundstelle,zweitlink})),
      ...ab+anzahl<treffer.length && {weiter_ab:ab+anzahl},
      ...!treffer.length && {moeglich:{themen:werte('themen'),formate:werte('format'),sprachen:werte('sprache')}}}
    },
    async vorschlagen({url,was}) {
      const {liste}=await laden(), ohne=u=>u.replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,'')
      const vorhanden=liste.find(q=>[q.url,q.zweitlink].filter(Boolean).some(u=>ohne(u)===ohne(url)))
      if (vorhanden) return {bereits_vorhanden:vorhanden.titel}
      const inhalt=`### Link zur Quelle\n\n${url}\n\n### Was erfahren wir dort?\n\n${was}\n`
      return {hinweis:'Noch nichts gesendet. Die Person öffnet den Link, prüft den Text und reicht ihn auf GitHub selbst ein. Der Vorschlag ist öffentlich.',
        link:vorschlag+'?title='+encodeURIComponent('[Bibliothek] Quelle vorschlagen')+'&body='+encodeURIComponent(inhalt)}
    },
    async besuche(tage=14) {
      const zeilen=(await text(statistik).catch(()=>{ throw new Hinweis('Die Statistik ist gerade nicht erreichbar.') })).trim().split(/\r?\n/).map(z=>z.split(','))
      const felder=zeilen.shift()
      if (felder[0]!=='datum_utc') throw new Hinweis('Die Statistik hat ein unbekanntes Format.')
      return {hinweis:'Seitenaufrufe je Tag (UTC), keine einzelnen Personen.',tage:zeilen.slice(-tage).map(z=>Object.fromEntries(z.map((w,i)=>[felder[i],/^\d+$/.test(w)?Number(w):w])))}
    }
  }
}
