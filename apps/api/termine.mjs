import {mailvorlage,fusszeile} from './mailvorlage.mjs'
import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {beteiligt,empfaenger} from './nachrichten.mjs'

const konto=z.number().int().positive()
const zeit=z.number().int().positive().max(8640000000000)
const zeile=z.string().trim().min(1).max(160).regex(/^[^\p{Cc}]+$/u)
const verschieden=liste=>new Set(liste).size===liste.length
const ort=z.discriminatedUnion('art',[
  z.strictObject({art:z.literal('livekit')}),
  z.strictObject({art:z.literal('adresse'),wert:zeile}),
  z.strictObject({art:z.literal('link'),wert:z.string().max(1000).refine(s=>{
    if (!/^https:\/\//i.test(s) || /[\s\p{Cc}]/u.test(s) || !URL.canParse(s)) return false
    const ziel=new URL(s)
    return ziel.protocol==='https:' && !ziel.username && !ziel.password
  })})
])
const quelle=z.strictObject({art:z.enum(['frage','aufgabe','wissen','chat']),id:z.string().regex(/^[a-z0-9-]{1,80}$/)})
const gaestekonten=z.array(konto).max(500)
const gastliste=gaestekonten.min(1).refine(verschieden)
const vorschlaege=z.array(zeit).min(1).max(12).refine(verschieden)
const plan=z.strictObject({
  vorgang:z.uuid().optional(),titel:zeile,quelle:quelle.optional(),ort,dauer:z.number().int().min(5).max(480),
  zeiten:vorschlaege,
  gaeste:gastliste,
  alle:z.boolean().optional(),fest:z.boolean().optional()
})
const stand={version:z.number().int().nonnegative()}
const wahl=z.enum(['ja','vielleicht','nein'])
const antworten=z.array(wahl.nullable()).min(1).max(12)
const aenderung=z.union([
  z.strictObject({aktion:z.literal('antwort'),...stand,zeit,wahl,vorher:wahl.nullable()}),
  z.strictObject({aktion:z.literal('antwort'),...stand,werte:antworten,vorher:antworten.nullable().optional()}),
  z.strictObject({aktion:z.literal('vorschlaege'),...stand,zeiten:vorschlaege,gaeste:gastliste.optional()}),
  z.strictObject({aktion:z.literal('teilnahme'),...stand,folge:z.number().int().nonnegative(),
    wahl,vorher:zeit.nullable()}),
  z.strictObject({aktion:z.literal('festlegen'),...stand,zeit:zeit,ort,gaeste:gaestekonten.refine(verschieden).optional()}),
  z.strictObject({aktion:z.literal('gaeste'),...stand,gaeste:gastliste}),
  z.strictObject({aktion:z.literal('ausblenden'),...stand}),
  z.strictObject({aktion:z.literal('absagen'),...stand})
])

function pruefe(ok,status=400) {
  if (!ok) throw Object.assign(new Error('Termin konnte nicht verarbeitet werden.'),{status})
}
function gaestePruefen({gaeste,quelle,alle},ich,daten,mitglieder) {
  const aktiv=new Map(mitglieder.filter(k=>k.status==='aktiv').map(k=>[k.konto,k.name]))
  pruefe(!gaeste.includes(ich.id) && gaeste.every(k=>aktiv.has(k)))
  if (alle) pruefe(ich.verwaltung && gaeste.length===aktiv.size-1,403)
  if (aktiv.size>2 && gaeste.length===aktiv.size-1 && quelle?.art!=='chat') pruefe(ich.verwaltung,403)
  if (quelle) {
    const feld={frage:'fragen',aufgabe:'aufgaben',wissen:'dokumente',chat:'nachrichten'}[quelle.art]
    const eintrag=daten?.[feld]?.find(e=>e.id===quelle.id)
    pruefe(eintrag,404)
    if (quelle.art==='chat') {
      pruefe(!alle && beteiligt(eintrag,ich.name),403)
      const runde=[eintrag.von,...empfaenger(eintrag)]
      pruefe(gaeste.every(k=>runde.includes(aktiv.get(k))),403)
    }
  }
}

export function neuerTermin(eingabe,ich,daten,mitglieder,jetzt=Date.now()) {
  const p=plan.safeParse(eingabe)
  pruefe(p.success)
  const {zeiten,gaeste,titel,ort,dauer,quelle}=p.data
  pruefe(!p.data.fest || zeiten.length===1)
  pruefe(zeiten.every(t=>t>jetzt && t%60000===0))
  gaestePruefen(p.data,ich,daten,mitglieder)
  return {id:p.data.vorgang??randomUUID(),titel,quelle,ort,dauer,zeiten:zeiten.sort((a,b)=>a-b),
    ...p.data.fest && {zeit:zeiten[0]},von:ich.id,kreis:[ich.id,...gaeste],antworten:{},version:0,folge:0,erstellt:jetzt,geaendert:jetzt}
}

// Verfügbarkeit bei der Terminfindung und verbindliche Teilnahme sind getrennte Entscheidungen.
export function teilnahmeSetzen(t,konto,wahl,folge,jetzt=Date.now(),stempel=jetzt) {
  pruefe(t.kreis.includes(konto),404)
  pruefe(konto!==t.von,403)
  pruefe(t.zeit && !t.abgesagt && t.zeit+t.dauer*60000>jetzt && t.folge===folge,409)
  const alt=t.teilnahmen?.[konto]
  if (alt && stempel<=alt.stand) return t
  return {...t,version:t.version+1,teilnahmen:{...t.teilnahmen,[konto]:{wahl,stand:stempel}}}
}

export function terminAendern(t,eingabe,konto,jetzt=Date.now(),kontext) {
  pruefe(t.kreis.includes(konto),404)
  const befehl=aenderung.safeParse(eingabe)
  pruefe(befehl.success)
  const b=befehl.data
  if (b.aktion==='ausblenden') {
    const ende=t.zeit?t.zeit+t.dauer*60000:t.zeiten.at(-1)
    pruefe(b.version===t.version && (t.abgesagt || jetzt>=ende),409)
    // Persönliche Listenänderungen lassen Kalenderfolge und ausstehende Post unberührt.
    return {...t,ausgeblendet:[...new Set([...(t.ausgeblendet??[]),konto])]}
  }
  if (b.aktion==='teilnahme') {
    const alt=t.teilnahmen?.[konto]
    pruefe(b.version<=t.version && (b.vorher===(alt?.stand??null) || alt?.wahl===b.wahl),409)
    const aktualisiert=teilnahmeSetzen(t,konto,b.wahl,b.folge,jetzt,Math.max(jetzt,(alt?.stand??0)+1))
    return alt?.wahl===b.wahl?t:aktualisiert
  }
  pruefe(!t.abgesagt && b.version<=t.version,409)
  const neu={...t,erstellt:t.erstellt??t.geaendert,version:t.version+1}
  if (b.aktion==='antwort') {
    // Ältere Clients schicken Positionen. Nach einem Zeitwechsel sind sie nicht mehr eindeutig.
    pruefe(!t.zeit && b.version>=(t.vorschlagsversion??0) && t.zeiten.some(z=>z>jetzt),409)
    const eigene=t.antworten[konto]??null
    if (b.zeit) {
      const i=t.zeiten.indexOf(b.zeit)
      pruefe(i>=0 && b.zeit>jetzt,409)
      const bisher=eigene?.[i]??null
      if (bisher===b.wahl) return t
      pruefe(b.vorher===bisher,409)
      const werte=t.zeiten.map((_,j)=>j===i?b.wahl:eigene?.[j]??null)
      return {...neu,antworten:{...t.antworten,[konto]:werte}}
    }
    pruefe(b.version===t.version || JSON.stringify(b.vorher)===JSON.stringify(eigene),409)
    pruefe(b.werte.length===t.zeiten.length)
    pruefe(t.zeiten.every((z,i)=>z<=jetzt || b.werte[i]!==null))
    neu.antworten={...t.antworten,[konto]:t.zeiten.map((z,i)=>z<=jetzt?eigene?.[i]??null:b.werte[i])}
    return neu
  }
  pruefe(b.version===t.version,409)
  pruefe(t.von===konto,403)
  pruefe(!t.zeit || t.zeit+t.dauer*60000>jetzt,409)
  if (b.gaeste) {
    pruefe(kontext?.profil.id===konto,403)
    pruefe(t.zeit || b.gaeste.length)
    gaestePruefen({gaeste:b.gaeste,quelle:t.quelle?.art==='chat'?t.quelle:undefined},
      kontext.profil,kontext.daten,kontext.mitglieder)
    neu.kreis=[konto,...b.gaeste]
    for (const feld of ['antworten','teilnahmen','einladungen']) {
      if (t[feld]) neu[feld]=Object.fromEntries(Object.entries(t[feld]).filter(([k])=>neu.kreis.includes(Number(k))))
    }
  }
  const andere=neu.kreis.length!==t.kreis.length || neu.kreis.some(k=>!t.kreis.includes(k))
  if (b.aktion==='vorschlaege') {
    pruefe(!t.zeit && t.zeiten.at(-1)>jetzt,409)
    const zeiten=b.zeiten.sort((a,b)=>a-b)
    pruefe(t.zeiten.every(z=>z>jetzt || zeiten.includes(z)),409)
    pruefe(zeiten.every(z=>z%60000===0 && (z>jetzt || t.zeiten.includes(z))) && zeiten.at(-1)>jetzt)
    pruefe(zeiten.length!==t.zeiten.length || zeiten.some((z,i)=>z!==t.zeiten[i]),409)
    // Antworten gehören zu einem Zeitpunkt, auch wenn davor eine neue Zeile eingefügt wird.
    const positionen=zeiten.map(z=>t.zeiten.indexOf(z))
    const antworten={}
    for (const [k,alt] of Object.entries(neu.antworten)) {
      const werte=positionen.map(i=>alt[i]??null)
      if (werte.some(Boolean)) antworten[k]=werte
    }
    return {...neu,zeiten,antworten,vorschlagsversion:neu.version,geaendert:jetzt}
  }
  if (b.aktion==='gaeste') {
    pruefe(!t.zeit && t.zeiten.at(-1)>jetzt && andere,409)
    return {...neu,geaendert:jetzt}
  }
  if (b.aktion==='absagen') neu.abgesagt=true
  else {
    // Bei einer reinen Änderung der Gäste bleiben der Raum und die übrigen Kalendereinladungen gültig.
    if (b.zeit===t.zeit && b.ort.art===t.ort.art && b.ort.wert===t.ort.wert) {
      pruefe(andere,409)
      neu.kalenderNr=(t.kalenderNr??t.folge)+1
      neu.terminstand=t.terminstand??t.geaendert
      neu.einladungen??={}
      for (const k of b.gaeste) if (!t.kreis.includes(k)) neu.einladungen[k]=neu.kalenderNr
      return {...neu,geaendert:jetzt}
    }
    pruefe(b.zeit>jetzt && b.zeit%60000===0)
    pruefe(t.zeit || t.zeiten.includes(b.zeit))
    if (t.zeit!==b.zeit) delete neu.teilnahmen
    neu.zeit=b.zeit
    neu.ort=b.ort
  }
  if (t.zeit) neu.folge=(t.kalenderNr??t.folge)+1
  delete neu.kalenderNr
  delete neu.terminstand
  delete neu.einladungen
  neu.geaendert=jetzt
  return neu
}

// Private Einladungen gehören weder in den gemeinsamen Arbeitsbereich noch in die MCP-Antwort.
export function lokaleTermine(db) {
  db.exec('CREATE TABLE IF NOT EXISTS termine(id TEXT PRIMARY KEY, inhalt TEXT NOT NULL)')
  const lesen=db.prepare('SELECT inhalt FROM termine WHERE id=?')
  const liste=db.prepare('SELECT inhalt FROM termine')
  const speichern=db.prepare('INSERT OR REPLACE INTO termine VALUES (?,?)')
  function holen(id,konto) {
    const zeile=lesen.get(id)
    const t=zeile && JSON.parse(zeile.inhalt)
    pruefe(t?.kreis.includes(konto),404)
    return t
  }
  const sichtbar=({ausgeblendet,...termin})=>termin
  return {holen:(id,konto)=>sichtbar(holen(id,konto)),
    raum:id=>JSON.parse(lesen.get(id)?.inhalt??'null'),
    liste:konto=>liste.all().map(z=>JSON.parse(z.inhalt)).filter(t=>t.kreis.includes(konto) && !t.ausgeblendet?.includes(konto)).map(sichtbar),
    schreiben(id,befehl,profil,daten,mitglieder) {
      db.exec('BEGIN IMMEDIATE')
      try {
        // Teambezug nur in der lokalen Probe. Sichtbar bleibt der Termin
        // ausschließlich im ausdrücklich ausgewählten Einladungskreis.
        const {team,...eingabe}=befehl??{}
        const t=id?terminAendern(holen(id,profil.id),befehl,profil.id,Date.now(),{profil,daten,mitglieder}):neuerTermin(eingabe,profil,daten,mitglieder)
        if (!id && team!==undefined) t.team=team
        if (t.team!==undefined && (!id || befehl.gaeste)) {
          const gruppe=daten?.teams?.find(g=>g.id===t.team)
          pruefe(gruppe && t.kreis.every(k=>gruppe.mitglieder.includes(mitglieder.find(p=>p.konto===k)?.name)),403)
        }
        if (!id && lesen.get(t.id)) {
          const alt=holen(t.id,profil.id)
          pruefe(alt.von===profil.id,409)
          db.exec('COMMIT')
          return sichtbar(alt)
        }
        speichern.run(t.id,JSON.stringify(t))
        db.exec('COMMIT')
        return sichtbar(t)
      } catch (fehler) {
        db.exec('ROLLBACK')
        throw fehler
      }
    }
  }
}

export function terminbrief(t,basis,organisator,vorschau=false,eigen=false,entfernt=false,aktualisierung=false,zeitwechsel=false) {
  const titel=aktualisierung?'Gästeliste aktualisiert':t.abgesagt?'Abgesagt':!t.zeit?(zeitwechsel?'Zeiten geändert':'Termin finden'):t.folge?'Termin geändert':eigen?'Dein Termin':'Einladung'
  const video=t.zeit && !t.abgesagt && t.ort.art==='livekit'
  const ziel=basis+'/os/termine'+(entfernt?'':'/'+t.id)
  const antwort=t.zeit && !eigen && !t.abgesagt
  const zeit=ms=>new Date(ms).toLocaleString('de-DE',{dateStyle:'full',timeStyle:'short',timeZone:'Europe/Berlin'})
  const wer=eigen?'Du hast':organisator+' hat'
  const einleitung=aktualisierung?'Die Gästeliste oder eine Antwort hat sich geändert. Die Uhrzeit bleibt gleich.':entfernt?'Deine Einladung zu diesem Termin wurde zurückgezogen.':t.abgesagt?wer+' das Treffen abgesagt.':t.zeit
    ?wer+(t.folge?' den Termin geändert.':' den Termin festgelegt.'):zeitwechsel?organisator+' hat die Zeitvorschläge geändert. Antworten auf unveränderte Zeiten bleiben erhalten. Zu mindestens einer Zeit fehlt deine Antwort noch.':organisator+' möchte wissen, wann du Zeit hast.'
  const absaetze=t.abgesagt?[]:[
    ...t.zeit?[zeit(t.zeit)]:t.zeiten.map(zeit),
    t.dauer+' Minuten · Berliner Zeit',
    t.ort.art==='livekit'?'MITTE Video · Der Raum öffnet 15 Minuten vor Beginn.':t.ort.wert,
    ...eigen && t.zeit && !aktualisierung?['Du hast bereits zugesagt. Fehlt der Eintrag in deinem Kalender? Öffne den Termin und wähle „In Kalender eintragen“.']:[],
    ...antwort?['Alle Eingeladenen sehen deine Antwort in MITTE OS. Bei aktivierten Terminmails erhält die Organisation auch eine Kalenderaktualisierung.']:[]
  ]
  const label=entfernt?'Alle Termine':antwort?'Zu- oder absagen':t.zeit||t.abgesagt?'Termin ansehen':'Verfügbarkeit angeben'
  const zusatz=video?{ziel:basis+'/os/konferenz/'+t.id,label:'Zum Videoanruf'}:null
  const ende=fusszeile(basis,vorschau?'Vorschau. Diese E-Mail wurde nicht versendet.':
    eigen?'Du erhältst diese Nachricht, weil du das Treffen in MITTE OS organisierst.':
    'Du erhältst diese Nachricht als Gast eines Treffens in MITTE OS.')
  return {titel:(entfernt?'Einladung zurückgezogen':titel)+' · '+t.titel,
    text:[t.titel,einleitung,...absaetze,label+' → '+ziel,...zusatz?[zusatz.label+' → '+zusatz.ziel]:[],ende.text].join('\n\n'),
    html:mailvorlage({titel,textlogo:!!t.zeit,rubrik:titel,ueberschrift:t.titel,einleitung,absaetze,aktion:{ziel,label},zusatz,ende})}
}

export function terminVorschau(t,basis,organisator,konto) {
  return terminbrief(t,basis,organisator,true,t.von===konto && !!t.zeit).html
}

const datum=ms=>new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g,'')
const wert=s=>s.replace(/[\\;,]/g,'\\$&').replace(/\r?\n/g,'\\n')
// Kalenderzeilen dürfen auch bei Umlauten höchstens 75 Bytes lang sein.
function falten(s) {
  let zeile='',fertig=''
  for (const zeichen of s) {
    if (Buffer.byteLength(zeile+zeichen)>75) { fertig+=zeile+'\r\n'; zeile=' ' }
    zeile+=zeichen
  }
  return fertig+zeile
}
// In der persönlichen Einladung der Organisation stehen auch die aktuellen Gäste.
// Eine importierbare Kopie ohne Einladung bleibt frei von Teilnehmeradressen.
function teilnehmerzeile(t,id,mail,name,antwort=false) {
  const status=t.von===id?'ACCEPTED':({ja:'ACCEPTED',nein:'DECLINED',vielleicht:'TENTATIVE'})[t.teilnahmen?.[id]?.wahl]??'NEEDS-ACTION'
  const anfordern=antwort && !t.abgesagt && status==='NEEDS-ACTION'
  const anzeige=name?';CN="'+name.replace(/[\p{Cc}"]/gu,' ').trim()+'"':''
  return 'ATTENDEE'+anzeige+';ROLE=REQ-PARTICIPANT;PARTSTAT='+status+';RSVP='+(anfordern?'TRUE':'FALSE')+':mailto:'+mail
}

export function kalender(t,basis,mail,konto,antwortadresse,eintrag=false,personen=[]) {
  pruefe(t.zeit,409)
  const ziel=basis+'/os/termine/'+t.id
  const ort=t.ort.art==='livekit'?basis+'/os/konferenz/'+t.id:t.ort.wert
  const absage=t.abgesagt
  pruefe(z.email().safeParse(mail).success && (!antwortadresse || z.email().safeParse(antwortadresse).success))
  const eigen=t.von===konto
  const teilnehmer=[teilnehmerzeile(t,konto,mail,null,!!antwortadresse)]
  if (eigen && !absage && !eintrag) {
    const gaeste=new Map(personen.map(p=>[p.id,p]))
    for (const id of t.kreis) {
      const gast=gaeste.get(id)
      if (id!==konto && gast && z.email().safeParse(gast.mail).success) {
        teilnehmer.push(teilnehmerzeile(t,id,gast.mail,gast.name))
      }
    }
  }
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MITTE//Termine//DE',
    ...eintrag?[]:['METHOD:'+(absage?'CANCEL':'REQUEST')],'BEGIN:VEVENT','UID:'+t.id+'@mitte.de','CLASS:PRIVATE',
    'SEQUENCE:'+(t.einladungen?.[konto]??t.folge),'DTSTAMP:'+datum(eigen?(t.kalenderstand??t.geaendert):t.geaendert),'DTSTART:'+datum(t.zeit),
    'DTEND:'+datum(t.zeit+t.dauer*60000),'SUMMARY:'+wert(t.titel),
    ...eintrag?[]:['ORGANIZER;CN=MITTE:mailto:'+(antwortadresse??'updates@mitte.de'),...teilnehmer],
    'STATUS:'+(absage?'CANCELLED':'CONFIRMED'),
    ...absage?[]:['LOCATION:'+wert(ort),'DESCRIPTION:'+wert('Termindetails und Antworten in MITTE OS → '+ziel)],
    'END:VEVENT','END:VCALENDAR',''].map(falten).join('\r\n')
}
