import ICAL from 'ical.js'

// Eine Antwort bezieht sich genau auf einen Termin und die eigene Adresse.
// Nachrichtentext, Betreff, Links und weitere Anhänge bleiben im Empfangsdienst.
export function kalenderantwort(brief,ziel) {
  const von=brief.from.address.toLowerCase()
  const dateien=brief.attachments.filter(a=>a.mimeType==='text/calendar')
  if (!dateien.length) dateien.push(...brief.attachments.filter(a=>a.mimeType==='application/ics'))
  if (dateien.length!==1) return
  const {content,method}=dateien[0]
  if (content.byteLength>128*1024 || (method && method!=='REPLY')) return
  try {
    const kalender=new ICAL.Component(ICAL.parse(new TextDecoder().decode(content)))
    const einzeln=(teil,name)=>{
      const felder=teil.getAllProperties(name)
      if (felder.length!==1) throw Error('Kalenderfeld fehlt oder ist mehrdeutig.')
      return felder[0]
    }
    if (kalender.name!=='vcalendar' || einzeln(kalender,'method').getFirstValue()!=='REPLY') return
    const termine=kalender.getAllSubcomponents('vevent')
    if (termine.length!==1 || termine[0].hasProperty('recurrence-id')) return
    const t=termine[0],gast=einzeln(t,'attendee')
    if (gast.getFirstValue().toLowerCase()!=='mailto:'+von ||
        einzeln(t,'organizer').getFirstValue().toLowerCase()!=='mailto:'+ziel) return
    const wahl=new Map([['ACCEPTED','ja'],['DECLINED','nein'],['TENTATIVE','vielleicht']]).get(gast.getParameter('partstat'))
    const id=/^([a-f0-9-]{36})@mitte\.de$/.exec(einzeln(t,'uid').getFirstValue())?.[1]
    const folge=t.hasProperty('sequence')?einzeln(t,'sequence').getFirstValue():0
    const datum=einzeln(t,'dtstamp').getFirstValue()
    if (!wahl || !id || !Number.isSafeInteger(folge) || folge<0 || !datum.toICALString().endsWith('Z')) return
    return {art:'termin',id,folge,von,ziel,wahl,stand:datum.toJSDate().getTime()}
  } catch {
    // Fremde oder beschädigte Einladungen verwerfen.
    return undefined
  }
}
