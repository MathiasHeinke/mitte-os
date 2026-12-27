import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Script} from 'node:vm'
import {createTwoFilesPatch,applyPatch,parsePatch} from 'diff'
import {z} from 'zod'
import postcss from 'postcss'
import {pruefe,Hinweis} from './modelle.mjs'

export const hash=s=>createHash('sha256').update(s).digest('hex')
export const web=name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8')
const dateien=['navigation.js','arbeit.js','mitte.js','gestaltung.css','start.js','start.css',
  'dokumentation.js','dokumentation.css','beitraege.css','gemeinsam.css','bearbeiten.js','feedback.js']
export const original=Object.fromEntries(dateien.map(n=>[n,web(n)]))
export const basis=hash(JSON.stringify(original))

// Ansicht und Fundstellen sind eine Lesehilfe, keine vorgefertigten Änderungen.
export const ansichten={
  menue:['Kontomenü','navigation.js','profilmenue|profilknopf|leistenFoto|profilOeffnen|profilSchliessen'],
  aufgabe:['Aufgabe','arbeit.js','aufgabenseite|metadaten|eigenschaften|hilfeangabe'],
  liste:['Aufgabenliste','arbeit.js','aufgabenliste|aufgabenSeite|aufgabenHinweis|aufgabenfilter'],
  projekt:['Projekt','mitte.js','projektseite|projektbeschreibung|projektname'],
  fragen:['Diskussionen','mitte.js','fragenliste|diskussionen|fragenzahlen|fragenoptionen'],
  beitrag:['Diskussion','mitte.js','gespraech|diskussionsverlauf|reaktionen|ausgang'],
  start:['Startseite','start.js','startseite|startinhalt|startlinks|einstieg|postzeile'],
  wissen:['Artikel','dokumentation.js','lesen|doku-artikel|doku-inhalt|historie'],
  entscheidung:['Entscheidung','mitte.js','entscheidungsseite|entscheidungsliste|umsetzung|beschluss'],
  feedback:['Feedback','feedback.js','feedbackSeite|ticket|meldung']
}
export function empfehlung(titel) {
  const match=[['menue',/profil|avatar|kontomenü|kontomenu/i],['liste',/aufgabenliste|aufgabenübersicht/i],
    ['start',/startseite|dashboard|einstieg/i],['wissen',/artikel|dokumentation/i],
    ['entscheidung',/entscheidung|beschluss/i],['feedback',/feedback/i],['projekt',/projekt/i],
    ['fragen',/diskussionsliste|diskussionen/i],['beitrag',/diskussion|antwort|beitrag/i]]
  return match.find(([,r])=>r.test(titel))?.[0]||'aufgabe'
}
export function ausschnitte(ansicht,wunsch,quellen,patch='') {
  // Vorherige Eingriffe müssen auch dann lesbar bleiben, wenn eine Korrektur
  // die für den ersten Entwurf ausschlaggebenden Suchwörter entfernt hat.
  const aenderungen=new Map(parsePatch(patch).map(d=>[d.newFileName.slice('b/apps/web/'.length),d.hunks]))
  const [,haupt,muster]=ansichten[ansicht]
  const datei=ansicht==='start'?'start.css':ansicht==='wissen'?'dokumentation.css':'gestaltung.css'
  const teile=[haupt,datei]
  if(haupt!=='mitte.js') teile.push('mitte.js')
  if(ansicht==='aufgabe') teile.push('bearbeiten.js')
  if(ansicht==='beitrag') teile.push('beitraege.css')
  for(const name of aenderungen.keys()) if(!teile.includes(name)) teile.push(name)
  const auswahl={},abschnitte=[]
  const woerter=Array.from(new Set(wunsch.toLowerCase().match(/[\p{Letter}]{5,}/gu)||[]))
    .filter(x=>!['einem','einen','sollen','meine','werden','einer','bitte','unter','dieser','ändere'].includes(x)).slice(0,20)
  for(const name of teile) {
    const zeilen=quellen[name].split('\n')
    const css=name.endsWith('.css')
    const relevant=name==='mitte.js' && haupt!==name?/^function (bild|taste|knopf|kopf)\(/:
      name==='bearbeiten.js'?/^function aufgabenFelder\(/:new RegExp(muster,'i')
    const gruppen=[]
    // Ganze CSS-Regeln statt der ersten schließenden Klammer. Übergeordnete
    // @media- und @container-Bedingungen gehören zur jeweiligen Fundstelle.
    const regeln=new Map()
    if(css) postcss.parse(quellen[name],{from:undefined}).walkRules(r=>{
      for(let zeile=r.source.start.line;zeile<=r.source.end.line;zeile++) regeln.set(zeile-1,r)
    })
    for(const [i,l] of zeilen.entries()) {
      if(!l.trim()) continue
      const treffer=woerter.filter(x=>l.toLowerCase().includes(x)).length
      let punkte=(relevant.test(l)?40:0)+treffer
      if(name===haupt && /^function /.test(l) && relevant.test(l)) punkte+=60
      if(css && relevant.test(l) && /^[.#]/.test(l)) punkte+=30
      if(!punkte) continue
      let von=i,bis=i
      if(css) {
        const regel=regeln.get(i)
        if(!regel) continue
        von=regel.source.start.line-1
        bis=regel.source.end.line-1
      } else {
        while(von>0 && !/^function |^  function |^const /.test(zeilen[von]) && i-von<32) von--
        while(bis<zeilen.length-1 && !/^}$|^  }$/.test(zeilen[bis]) && bis-i<45) bis++
        if(i===von && /^function /.test(l)) {
          while(bis<zeilen.length-1 && !/^}$/.test(zeilen[bis]) && bis-i<68) bis++
        }
      }
      gruppen.push({punkte,von,bis})
    }
    const erlaubt=new Set()
    let rest=name===haupt?11600:css?5300:2400
    for(const h of aenderungen.get(name)??[]) {
      const von=Math.max(1,h.newStart-3),bis=Math.min(zeilen.length,h.newStart+h.newLines+3)
      for(let i=von;i<=bis;i++) {
        if(!erlaubt.has(i)) rest-=zeilen[i-1].length+6
        erlaubt.add(i)
      }
    }
    for(const {von,bis} of gruppen.sort((a,b)=>b.punkte-a.punkte)) {
      let laenge=0
      for(let i=von;i<=bis;i++) if(!erlaubt.has(i+1)) laenge+=zeilen[i].length+6
      if(laenge>rest && erlaubt.size) continue
      for(let i=von;i<=bis;i++) erlaubt.add(i+1)
      rest-=laenge
    }
    if(!erlaubt.size) continue
    if(css) for(const nr of erlaubt) {
      for(let r=regeln.get(nr-1)?.parent;r?.type==='atrule';r=r.parent) {
        erlaubt.add(r.source.start.line)
        erlaubt.add(r.source.end.line)
      }
    }
    auswahl[name]=erlaubt
    abschnitte.push('DATEI '+name+'\n'+zeilen.flatMap((l,i)=>erlaubt.has(i+1)?[(i+1)+'|'+l]:[]).join('\n'))
  }
  return {auswahl,quelle:abschnitte.join('\n\n')}
}

const aenderung=z.strictObject({datei:z.enum(dateien),von:z.number().int().positive(),
  bis:z.number().int().positive(),inhalt:z.string().max(8000)})
export const format=z.strictObject({
  art:z.enum(['aenderung','einwand','rueckfrage','antwort','geprueft','nacharbeit']),
  text:z.string().trim().min(1).max(6000),
  pruefung:z.string().trim().max(2400).default(''),
  edits:z.array(aenderung).max(12).default([])
})

export function auswerten(antwort,art) {
  let wert
  try {
    wert=format.parse(JSON.parse(antwort.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'')))
  } catch {throw new Hinweis('Das Modell hat keinen lesbaren Entwurf geliefert. Bitte die Aufgabe eingrenzen oder das Modell wechseln.')}
  const erlaubt={entwurf:['aenderung','einwand','rueckfrage'],frage:['antwort','einwand','rueckfrage'],kontrolle:['geprueft','nacharbeit','einwand','rueckfrage']}
  pruefe(erlaubt[art].includes(wert.art),'Das Ergebnis passt nicht zum Auftrag. Es wurde nichts übernommen.')
  pruefe((wert.art==='aenderung')===(wert.edits.length>0),'Text und Code stimmen nicht überein. Kein neuer Stand.')
  return wert
}

export function entwurf(alt,edits,auswahl) {
  const neu={...alt}
  for(const name of new Set(edits.map(e=>e.datei))) {
    const liste=edits.filter(e=>e.datei===name).sort((a,b)=>b.von-a.von)
    const zeilen=alt[name].split('\n')
    let grenze=zeilen.length+1
    for(const e of liste) {
      pruefe(e.von<=e.bis && e.bis<grenze && e.bis-e.von<100,'Überlappende oder ungültige Zeilen in '+name+'.')
      for(let i=e.von;i<=e.bis;i++) pruefe(auswahl[name]?.has(i),name+': Zeile '+i+' lag außerhalb des freigegebenen Ausschnitts.')
      pruefe(!/[\u0000\r]/.test(e.inhalt),'Ungültige Steuerzeichen in '+name+'.')
      zeilen.splice(e.von-1,e.bis-e.von+1,...(e.inhalt===''?[]:e.inhalt.replace(/\n$/,'').split('\n')))
      grenze=e.von
    }
    neu[name]=zeilen.join('\n')
  }
  return paket(alt,neu)
}

function paket(alt,neu) {
  const geaendert=Object.keys(neu).filter(n=>neu[n]!==original[n])
  pruefe(geaendert.length && Object.keys(original).some(n=>neu[n]!==alt[n]),'Der Entwurf enthält keine neue Änderung.')
  for(const name of geaendert) {
    try {
      if(name.endsWith('.js')) new Script(neu[name],{filename:name})
      else postcss.parse(neu[name],{from:undefined})
    } catch(e) {throw new Hinweis('Syntaxfehler in '+name+': '+(e.reason??e.message).slice(0,130)) }
  }
  const patch=geaendert.map(n=>createTwoFilesPatch('a/apps/web/'+n,'b/apps/web/'+n,original[n],neu[n],'','',{context:3})).join('')
  pruefe(patch.length<40000,'Die Änderung ist zu groß. Bitte in kleinere Aufgaben teilen.')
  const teile=patch.split(/^=+\n/m).filter(Boolean)
  pruefe(teile.length===geaendert.length && geaendert.every((n,i)=>applyPatch(original[n],teile[i])===neu[n]),'Die Änderung lässt sich nicht eindeutig anwenden.')
  return {patch,dateien:geaendert,kennung:hash(basis+patch),neu}
}
export function rekonstruktion(stand) {
  const neu={...original}
  if(!stand) return neu
  const teile=stand.patch.split(/^=+\n/m).filter(Boolean)
  for(const [i,n] of stand.dateien.entries()) {
    neu[n]=applyPatch(original[n],teile[i])
    pruefe(typeof neu[n]==='string','Der Quellstand hat sich geändert. Bitte neu beginnen.',409)
  }
  return neu
}

// Niemals die eingehenden Pfade an Git oder das Dateisystem übergeben.
// Erst aus den lokalen Originalen einen bytegleichen Patch nachbauen.
export function fremdeFassung(patch,{git=false,ausgang=original}={}) {
  pruefe(typeof patch==='string' && patch.length<40000 && !/[\u0000\r]/.test(patch),'Ungültige geteilte Fassung.')
  const neu={...ausgang}
  try {
    const teile=parsePatch(patch)
    pruefe(teile.length>0 && teile.length<=dateien.length,'Unbekannte Dateien.')
    for(const teil of teile) {
      const n=dateien.find(name=>teil.oldFileName==='a/apps/web/'+name && teil.newFileName==='b/apps/web/'+name)
      pruefe(n && neu[n]===ausgang[n] && teil.hunks.length<=100,'Nicht zugelassener Dateipfad.')
      neu[n]=applyPatch(ausgang[n],teil)
      pruefe(typeof neu[n]==='string','Fassung passt nicht zur lokalen Basis.')
    }
    const zurueck=git && ausgang!==original && dateien.every(n=>neu[n]===original[n])
    const a=zurueck?{neu,patch:undefined}:paket(ausgang,neu)
    // Ein reguläres `git diff ausgang -- apps/web` hat andere Kopfzeilen.
    // Auch dann nur das hier aus vollständigen Originaldateien erzeugte Delta speichern.
    if(git && a.patch!==patch) {
      const koepfe=patch.match(/^diff --git .+$/gm)||[]
      pruefe(koepfe.length===teile.length && teile.every((t,i)=>
        koepfe[i]==='diff --git '+t.oldFileName+' '+t.newFileName && t.hunks.length>0),
        'Kein vollständiger Git-Diff.')
      pruefe(!/^(?:old mode|new mode|new file|deleted file|rename |copy |GIT binary patch)/m.test(patch),'Nur Textänderungen sind möglich.')
    } else pruefe(a.patch===patch,'Abweichender Quellstand.')
    return a
  } catch {throw new Hinweis('Diese Fassung passt nicht zum freigegebenen Quelltext.',409)}
}
