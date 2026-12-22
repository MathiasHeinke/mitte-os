// Ein Ereignis kann mehrere Gründe für dieselbe Benachrichtigung haben.
// Die persönlichste Variante gewinnt. Zwei neue Beiträge bleiben zwei Ereignisse.
export const betreff = {
  feedback:'Neues Feedback zu MITTE OS',
  artikel:'Neuer Kommentar zu einem Artikel',
  direkt:'Du hast eine neue Direktnachricht',
  erwaehnung:'Du wurdest erwähnt',
  zuweisung:'Dir wurde eine Aufgabe zugewiesen',
  antwort:'Es gibt eine neue Antwort',
  aufgabe:'Eine Aufgabe wurde aktualisiert',
  diskussion:'Eine neue Diskussion wurde eröffnet',
  entscheidung:'Eine Entscheidung wurde festgehalten',
  projekt:'Es gibt Neuigkeiten im Projekt'
}

function erwaehnungen(inhalt,namen) {
  const treffer=new Set()
  if (typeof inhalt!=='string' || !inhalt.includes('@')) return treffer
  const text=inhalt.toLowerCase()
  // „Antworten“ setzt den vollständigen Anzeigenamen hinter das @.
  for (const fund of text.matchAll(/(?<![\p{L}\p{N}_.+-])@/gu)) {
    const anfang=fund.index+1
    for (const name of namen) {
      const wert=name.toLowerCase()
      if (!text.startsWith(wert,anfang)) continue
      const rest=text.slice(anfang+wert.length)
      if (/^[\p{L}\p{N}_@-]|^\.[\p{L}\p{N}]/u.test(rest)) continue
      treffer.add(name)
      break
    }
  }
  return treffer
}

const index = liste => new Map(liste.map(e=>[e.id,e]))
const veraendert = (alt,neu,felder) => !alt || felder.some(f=>alt[f]!==neu[f])

export function benachrichtigungen(vorher,jetzt,profil,mitglieder) {
  // Beim ersten Öffnen legt der Browser Beispiele an.
  if (!vorher || mitglieder.length<2) return []
  const ergebnis=[]
  const konten=new Map(mitglieder.map(k=>[k.name,k.konto]))
  const namen=[...konten.keys()]
  const langeZuerst=namen.toSorted((a,b)=>b.length-a.length)
  const teams=index(jetzt.teams)
  const projekte=index(jetzt.projekte)
  function projektgruppe(id) {
    const p=projekte.get(id)
    if (!p) return []
    const liste=teams.get(p.team)?.mitglieder
    return [p.person,...(Array.isArray(liste)?liste:[])]
  }
  function ereignis(ziel,gruppen,inhalt='',alt='') {
    const adressaten=new Map()
    for (const [art,gruppe] of gruppen) {
      for (const name of gruppe) {
        const konto=konten.get(name)
        if (konto && konto!==profil.id) adressaten.set(konto,art)
      }
    }
    const bisher=erwaehnungen(alt,langeZuerst)
    for (const name of erwaehnungen(inhalt,langeZuerst)) {
      const konto=konten.get(name)
      if (konto!==profil.id && !bisher.has(name) && adressaten.get(konto)!=='zuweisung') {
        adressaten.set(konto,'erwaehnung')
      }
    }
    for (const [konto,art] of adressaten) ergebnis.push({konto,art,ziel})
  }

  // Lesebestätigungen verändern vorhandene Einträge. Nur Anhänge an den Verlauf zählen.
  for (const m of jetzt.nachrichten.slice(vorher.nachrichten.length)) {
    if (m?.von===profil.name) ereignis('nachrichten',[['direkt',[m.an]]])
  }

  const alteProjekte=index(vorher.projekte)
  for (const p of jetzt.projekte) {
    const alt=alteProjekte.get(p.id)
    if (veraendert(alt,p,['titel','ziel','team','person','phase'])) {
      ereignis('projekt/'+p.id,[['projekt',projektgruppe(p.id)]],p.titel+'\n'+p.ziel,alt?alt.titel+'\n'+alt.ziel:'')
    }
  }

  const alteAufgaben=index(vorher.aufgaben)
  for (const a of jetzt.aufgaben) {
    const alt=alteAufgaben.get(a.id)
    const ziel='aufgabe/'+a.id
    const gruppe=projektgruppe(a.projekt)
    const beteiligt=[a.erstelltVon,alt?.person,...(alt?.kommentare||[]).map(k=>k?.person)]
    if (veraendert(alt,a,['titel','inhalt','person','status','prioritaet','projekt'])) {
      const zuweisung=a.person!==alt?.person?[a.person]:[]
      ereignis(ziel,[['projekt',gruppe],['aufgabe',[...beteiligt,a.person]],['zuweisung',zuweisung]],
        a.titel+'\n'+a.inhalt,alt?alt.titel+'\n'+alt.inhalt:'')
    }
    for (const k of a.kommentare.slice(alt?.kommentare.length||0)) {
      if (k?.person===profil.name) {
        ereignis(ziel,[['projekt',gruppe],['aufgabe',[a.person]],['antwort',beteiligt]],k.inhalt)
      }
    }
  }

  const bekannteArtikel=index(vorher.dokumente||[])
  for (const artikel of jetzt.dokumente||[]) {
    const bisher=bekannteArtikel.get(artikel.id)?.kommentare||[]
    const neu=(artikel.kommentare||[]).slice(bisher.length)
    if (!neu.length) continue
    const beteiligt=[artikel.fassungen[0].person,artikel.fassungen.at(-1).person,...bisher.map(k=>k.person)]
    for (const k of neu) {
      if (k.person===profil.name) ereignis('wissen/'+artikel.id+'/kommentare',[['artikel',beteiligt]],k.inhalt)
    }
  }

  const bekannteTickets=index(vorher.feedback||[])
  const verwaltung=mitglieder.filter(k=>k.verwaltung).map(k=>k.name)
  for (const ticket of jetzt.feedback||[]) {
    const alt=bekannteTickets.get(ticket.id)
    const ziel='feedback/'+ticket.id
    if (!alt) ereignis(ziel,[['feedback',verwaltung]],ticket.titel+'\n'+ticket.inhalt)
    for (const k of ticket.kommentare.slice(alt?.kommentare.length||0)) {
      ereignis(ziel,[['antwort',[ticket.person,...(alt?.kommentare||[]).map(b=>b.person),...verwaltung]]],k.inhalt)
    }
  }

  const alteFragen=index(vorher.fragen)
  for (const f of jetzt.fragen) {
    const alt=alteFragen.get(f.id)
    const ziel='frage/'+f.id
    const gruppe=f.projekt && f.projekt!=='allgemein'?projektgruppe(f.projekt):namen
    const beteiligt=[f.person,...(alt?.beitraege||[]).map(b=>b?.person)]
    if (!alt && f.person===profil.name) ereignis(ziel,[['diskussion',gruppe]],f.titel+'\n'+f.grund)
    for (const b of f.beitraege.slice(alt?.beitraege.length||0)) {
      if (b?.person===profil.name) ereignis(ziel,[['antwort',beteiligt]],b.inhalt)
    }
    for (const eintrag of f.verlauf.slice(alt?.verlauf.length||0)) {
      if (eintrag?.ergebnis && profil.verwaltung) {
        ereignis('entscheidung/'+f.id,[['entscheidung',namen]])
      } else if (f.projekt) {
        ereignis(ziel,[['projekt',gruppe],['antwort',beteiligt]])
      }
    }
  }
  return ergebnis
}
