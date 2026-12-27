// Optionales Modul für den lokalen Dienst. Der gemeinsam synchronisierte
// MITTE-Stand ist hier eine reine Lesequelle, auch für den Auftraggeber.
import {z} from 'zod'
import {randomUUID} from 'node:crypto'
import {anbieter,modellInfo,pruefe,Hinweis} from './modelle.mjs'
import {entwurf,auswerten,basis,ansichten,empfehlung,rekonstruktion,fremdeFassung} from './quellen.mjs'
import {vorbereiten,eintrag,seiten,bezugsstand} from './auftrag.mjs'
import {bildprobe,anwendbar,aktuell} from './probe.mjs'

const aktionen=['stand','modelle','vorbereiten','start','stoppen','bilder','teilen','widerrufen','uebergeben',
  'uebernehmen','zurueckholen','bestaetigen','export','zuruecklegen','wiederherstellen','behalten','limit','git-teilen','git-uebernehmen']
const eingabe=z.strictObject({
  aktion:z.enum(aktionen),seite:z.enum(Object.keys(seiten)),id:z.string().regex(/^[a-z0-9-]{1,120}$/),
  art:z.enum(['frage','entwurf','kontrolle']).default('frage'),version:z.int().nonnegative().optional(),
  modell:z.string().max(80).optional(),wunsch:z.string().trim().max(3000).default(''),
  ansicht:z.enum(Object.keys(ansichten)).optional(),beitraege:z.boolean().default(false),
  kennung:z.string().max(80).optional(),freigabe:z.string().max(80).optional(),
  ziel:z.int().positive().optional(),limit:z.int().min(1).max(100).optional(),
  git:z.boolean().optional(),weiter:z.boolean().optional(),commit:z.string().regex(/^[0-9a-f]{40}$/).optional(),
  abgabe:z.strictObject({stand:z.string().length(64),vorgang:z.uuid(),titel:z.string().max(120),inhalt:z.string().max(6000)}).optional(),
  neu:z.boolean().optional(),grund:z.string().trim().max(280).optional()
})
const konflikt='Jemand war schneller. Bitte den aktuellen Stand prüfen.'
const arten={frage:'Frage',entwurf:'Entwurf',kontrolle:'Gegenprüfung'}
const auswahl=Object.entries(ansichten).map(([id,[name]])=>({id,name}))
const satz=(s,wer,text,extra={})=>{
  s.verlauf.push({wer,text,zeit:Date.now(),...extra})
  s.verlauf=s.verlauf.slice(-60)
}

function laufVerwerfen(s) {
  // Eine getrennte Gegenprüfung hat die Autoren-Sitzung nicht fortgesetzt.
  if(s.lauf?.art!=='kontrolle') s.codex=null
  // Der letzte Versuch kann sich auf andere Kommentare beziehen als die
  // letzte lesbare Antwort. Diese behält bei Abbruch ihren eigenen Bezug.
  const alt=s.antwort??s.entwurf
  if(alt?.stand) {
    s.stand=alt.stand
    s.beitraege=alt.beitraege
  }
  s.lauf=null
}

function protokoll(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS ki_arbeit (
    schluessel TEXT PRIMARY KEY, version INTEGER NOT NULL, inhalt TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ki_bilder (
    schluessel TEXT NOT NULL, kennung TEXT NOT NULL, inhalt TEXT NOT NULL,
    PRIMARY KEY (schluessel,kennung)
  )`)
  const laden=db.prepare('SELECT inhalt FROM ki_arbeit WHERE schluessel=?')
  const setzen=db.prepare(`INSERT INTO ki_arbeit VALUES (?,?,?)
    ON CONFLICT(schluessel) DO UPDATE SET version=excluded.version,inhalt=excluded.inhalt
    WHERE ki_arbeit.version=excluded.version-1`)
  const holen=db.prepare('SELECT inhalt FROM ki_bilder WHERE schluessel=? AND kennung=?')
  const bilder=db.prepare('INSERT OR IGNORE INTO ki_bilder VALUES (?,?,?)')
  function speichern(k,s,fotos) {
    db.exec('BEGIN IMMEDIATE')
    try {
      s.version++
      pruefe(setzen.run(k,s.version,JSON.stringify(s)).changes===1,konflikt,409)
      if(fotos) bilder.run(k,s.entwurf.kennung,JSON.stringify(fotos))
      db.exec('COMMIT')
    } catch(e) {db.exec('ROLLBACK');throw e}
  }
  for(const {schluessel,inhalt} of db.prepare('SELECT schluessel,inhalt FROM ki_arbeit').all()) {
    const s=JSON.parse(inhalt)
    if(!s.lauf) continue
    s.fehler='Der Dienst wurde beendet. Die letzte vollständige Fassung ist erhalten.'
    satz(s,s.lauf.wer,'Lauf unterbrochen')
    laufVerwerfen(s)
    speichern(schluessel,s)
  }
  // Nur im synchronen Speicherabschnitt der gemeinsamen Git-Einreichung.
  function verbinden(k,s,ergebnis) {
    const e=s.entwurf
    e.gitVon=ergebnis.commit
    e.gitWeiter=true
    e.gitZweig=ergebnis.zweig
    e.gitGeteilt=ergebnis.commit
    s.version++
    pruefe(setzen.run(k,s.version,JSON.stringify(s)).changes===1,konflikt,409)
  }
  return {speichern,verbinden,lesen:k=>JSON.parse(laden.get(k)?.inhalt??'null'),
    bilder:(k,id)=>JSON.parse(holen.get(k,id)?.inhalt??'null')}
}

function ablegen(s) {
  s.codex=null
  if(s.entwurf) {
    s.frueher=[s.entwurf,...s.frueher.filter(v=>v.kennung!==s.entwurf.kennung)].slice(0,5)
  }
  s.entwurf=null
  s.gitText=null
  s.pruefung=null
  s.bestaetigt=null
  s.antwort=null
  s.fehler=''
}

export function werkbank({db,lesen,mitglieder,vorschlaege},{konten,modelle=anbieter(),probe=bildprobe,arbeitsplatz}) {
  const buch=protokoll(db)
  const freigaben=new Map()
  const erlaubt=id=>konten.has(id)
  const inhaber=()=>konten.values().next().value
  const person=id=>mitglieder().find(k=>k.konto===id && erlaubt(k.konto) && k.status==='aktiv')
  let lauf,geschlossen=false
  const gueltig=(profil,sitzung)=>pruefe(!geschlossen && sitzung() && person(profil.id),'Diese lokale Sitzung ist nicht mehr gültig.',401)

  function sicht(s,profil,ein,privat) {
    const ich=profil.id
    const veraltet=s.stand!==ein.stand || (!privat && s.basis!==basis)
    const mitglied=id=>person(id)?.name
    const {codex,...anzeige}=s
    return {...anzeige,fortsetzbar:!!codex,frueher:s.frueher.map(({kennung,nummer,text,modell,basis:alt,stand,beitraege})=>
      ({kennung,nummer,text,modell,veraltet:alt!==basis||stand!==bezugsstand(ein.e,beitraege)})),
      veraltet,privat,eigen:inhaber()===ich,amZug:s.fuehrung===ich,wer:mitglied(s.fuehrung),
      partner:mitglied(s.geteilt),auftraggeber:mitglied(inhaber()),angebotFuerMich:s.angebot===ich,
      einladbar:privat||ich!==inhaber()?[]:mitglieder().filter(k=>erlaubt(k.konto) && k.konto!==ich)
        .map(k=>({id:k.konto,name:k.name})),
      vorschlag:empfehlung(ein.titel),ansichten:privat?[]:auswahl,
      mitBeitraegen:!!(ein.e.kommentare?.length||ein.e.beitraege?.length)}
  }

  async function arbeiten(k,z,profil,sitzung,auftrag,job) {
    const {abbruch}=job
    const signal=AbortSignal.any([abbruch.signal,AbortSignal.timeout(240000)])
    const m=modellInfo(z.modell)
    const pruefen=()=>{
      signal.throwIfAborted()
      gueltig(profil,sitzung)
      const s=buch.lesen(k)
      pruefe(s.lauf?.nr===job.nr && s.fuehrung===profil.id,konflikt,409)
      pruefe(eintrag(lesen(),z,s.beitraege).stand===s.stand,'Der Eintrag wurde geändert. Die Antwort ist nicht mehr aktuell.',409)
      if(z.art!=='frage') aktuell()
      return s
    }
    let verbrauch
    try {
      const vorher=pruefen()
      const ausgabe=await modelle.rufen(z.modell,auftrag.prompt,signal,z.art,
        {entwurf:vorher.entwurf,sitzung:vorher.codex,auswahl:auftrag.auswahl,quelle:auftrag.quelle})
      verbrauch=ausgabe.verbrauch
      let s=pruefen()
      const wert=auswerten(ausgabe.text,z.art)
      const {art,text,pruefung}=wert
      const antwort={art,text,pruefung,modell:z.modell,name:m.name,wer:profil.name,verbrauch}
      let fotos
      if(art==='aenderung') {
        const a=entwurf(rekonstruktion(s.entwurf),wert.edits,auftrag.auswahl)
        s.lauf.schritt='Quelltext und beide Ansichten prüfen'
        buch.speichern(k,s)
        try {fotos=await probe(a,z.ansicht,signal)}
        catch(e) {if(e instanceof Hinweis) throw new Hinweis('Bildprobe: '+e.message);throw e}
        s=pruefen()
        const sichtbar=['schmal','breit'].filter(f=>fotos[f+'vorher']!==fotos[f+'nachher'])
        const bisher=s.entwurf
        const grundlage=bisher??s.gitText
        arbeitsplatz?.sichern(a.neu)
        const autoren=bisher?(bisher.familien??[modellInfo(bisher.modell).familie]):[]
        const familien=[...new Set([...autoren,m.familie])]
        ablegen(s)
        const bezug=arbeitsplatz?{von:bisher?.quelle??bisher?.von??null,
          vorgaenger:bisher && !bisher.quelle?[bisher.nummer,...(bisher.vorgaenger??[])]:[]}:{}
        s.entwurf={...antwort,familien,...bezug,gitVon:grundlage?.gitVon,gitWeiter:grundlage?.gitWeiter,
          gitZweig:grundlage?.gitZweig,auftrag:auftrag.arbeitsziel,nummer:++s.nummer,kennung:a.kennung,patch:a.patch,
          dateien:a.dateien,ansicht:z.ansicht,sichtbar,basis,stand:s.stand,beitraege:s.beitraege}
      } else if(z.art==='kontrolle') {
        s.pruefung={...antwort,kennung:s.entwurf.kennung}
        s.bestaetigt=null
      } else s.antwort={...antwort,auftrag:auftrag.arbeitsziel,frage:z.art==='frage'?z.wunsch:undefined,
        stand:s.stand,beitraege:s.beitraege,ansicht:z.ansicht}
      if(z.art==='entwurf') s.codex=ausgabe.thread??null
      s.fehler=''
      s.lauf=null
      const titel={aenderung:'Fassung '+s.nummer,einwand:'Einwand',rueckfrage:'Rückfrage',
        antwort:'Antwort',geprueft:'Ohne Einwand geprüft',nacharbeit:'Nacharbeit empfohlen'}
      satz(s,profil.name,titel[art]+' · '+m.name+(ausgabe.mcp?' · MCP'+(ausgabe.fortgesetzt?' · fortgesetzt':''):''),{verbrauch})
      buch.speichern(k,s,fotos)
    } catch(e) {
      if(geschlossen) return
      const s=buch.lesen(k)
      if(s?.lauf?.nr!==job.nr) return
      const gestoppt=abbruch.signal.aborted
      s.fehler=gestoppt?'Angehalten. Der letzte vollständige Stand bleibt erhalten.':
        signal.aborted?'Zeitlimit erreicht. Es wurde kein Ersatzmodell gestartet.':
        e instanceof Hinweis?e.message:'Anfrage fehlgeschlagen. Prüfe Modell und Verbindung.'
      satz(s,job.stoppVon??profil.name,(gestoppt?'Angehalten':'Abgebrochen')+' · '+m.name,{verbrauch})
      laufVerwerfen(s)
      buch.speichern(k,s)
    } finally {if(lauf===job) lauf=null}
  }

  async function ausfuehren(z,profil,sitzung,importiert) {
    gueltig(profil,sitzung)
    const wer=profil.name,ich=profil.id,chef=ich===inhaber(),privat=z.art==='frage'
    // Der frühere Modus kann eine Bearbeitung an das zweite Profil
    // übergeben. Er darf niemals einen neuen privaten Git-Entwurf sehen.
    if(z.git) pruefe(chef && !arbeitsplatz && !privat && !['teilen','widerrufen','uebergeben','uebernehmen','zurueckholen'].includes(z.aktion),
      'Ein privater Entwurf ist nicht übertragbar.',403)
    const k=privat?'privat:'+ich+':'+z.seite+':'+z.id:z.git?'git:'+ich+':'+z.id:'aufgabe:'+z.id
    pruefe(privat || z.seite==='aufgabe','Quelltext ist nur an Aufgaben verfügbar.')
    const daten=lesen(),bisher=buch.lesen(k),ein=eintrag(daten,z,bisher?.beitraege)
    const s=bisher??{version:0,basis,stand:ein.stand,nummer:0,anzahl:0,limit:8,verlauf:[],frueher:[],
      fuehrung:privat?ich:inhaber()}
    if(!privat && !chef && s.geteilt!==ich) {
      if(z.aktion==='stand') return {gesperrt:true}
      throw new Hinweis('Dieser Auftrag ist nicht mit dir geteilt.',403)
    }
    const ansicht=()=>sicht(s,profil,eintrag(daten,z,s.beitraege),privat)
    if(z.aktion==='stand') return ansicht()
    if(z.aktion==='modelle') return modelle.auswahl(chef,z.neu===true)
    if(z.aktion==='bilder') {
      pruefe(s.entwurf && s.entwurf.kennung===z.kennung,'Bitte den aktuellen Entwurf öffnen.',409)
      return buch.bilder(k,z.kennung)
    }
    const unveraendert=()=>{
      gueltig(profil,sitzung)
      pruefe(z.version===s.version && (buch.lesen(k)?.version??0)===s.version,konflikt,409)
      pruefe(eintrag(lesen(),z,s.beitraege).stand===ein.stand,'Der Eintrag hat sich geändert. Bitte neu laden.',409)
    }
    if(z.aktion==='stoppen') {
      // Der Übergang vom Modell zur Bildprobe erhöht die Version, nicht
      // die Laufkennung. Ein Stopp darf niemals den nächsten Lauf treffen.
      pruefe(s.lauf && lauf?.nr===s.lauf.nr &&
        (z.kennung===s.lauf.nr || (!z.kennung && z.version===s.version)),'Der Lauf ist bereits beendet.',409)
      lauf.stoppVon=wer
      lauf.abbruch.abort()
      await lauf.fertig
      const beendet=buch.lesen(k)
      return sicht(beendet,profil,eintrag(lesen(),z,beendet.beitraege),privat)
    }
    unveraendert()
    pruefe(!s.lauf,'Bitte den laufenden Auftrag zuerst anhalten.',409)
    const notiz=text=>{satz(s,wer,text);buch.speichern(k,s);return ansicht()}
    if(!privat && ['teilen','widerrufen','uebergeben','uebernehmen','zurueckholen'].includes(z.aktion)) {
      if(z.aktion==='uebernehmen') {
        pruefe(s.angebot===ich,'Keine offene Übergabe.',403)
        s.fuehrung=ich
        s.angebot=null
        return notiz('Bearbeitung übernommen')
      }
      if(z.aktion==='uebergeben') {
        pruefe(s.geteilt && s.fuehrung===ich,'Du bearbeitest diesen Auftrag nicht.',403)
        s.angebot=chef?s.geteilt:inhaber()
        return notiz('Übergabe an '+person(s.angebot).name+' angeboten')
      }
      pruefe(chef,'Nur der Auftraggeber darf den Zugriff ändern.',403)
      if(z.aktion==='teilen') {
        pruefe(!s.geteilt && z.ziel!==ich && person(z.ziel),'Kein passendes Mitglied ausgewählt.')
        s.geteilt=z.ziel
        return notiz('Entwürfe und Verlauf mit '+person(z.ziel).name+' geteilt')
      }
      s.fuehrung=ich
      s.angebot=null
      if(z.aktion==='widerrufen') s.geteilt=null
      return notiz(z.aktion==='widerrufen'?'Zugriff beendet':'Bearbeitung zurückgeholt')
    }
    if(z.aktion==='limit') {
      pruefe((privat||chef) && z.limit>=s.anzahl,'Das Limit darf nicht unter der bisherigen Zahl an Läufen liegen.')
      s.limit=z.limit
      return notiz('Limit: '+s.limit+' Modellaufrufe')
    }
    pruefe(s.fuehrung===ich,'Die andere Person bearbeitet den Auftrag.',403)
    pruefe(!s.angebot,'Es liegt bereits eine Übergabe vor.',409)
    if(z.aktion==='zuruecklegen') {
      ablegen(s)
      s.basis=basis
      s.beitraege=false
      s.letzte=null
      s.stand=eintrag(daten,z).stand
      return notiz('Neu angesetzt')
    }
    if(z.aktion==='git-uebernehmen') {
      pruefe(z.git && z.commit && vorschlaege && chef,'Bitte den privaten Entwurf öffnen.',403)
      const holen=()=>vorschlaege({id:z.id,aktion:'fassung',commit:z.commit},profil,sitzung)
      const gitWeiter=z.weiter===true
      const pruefeKopf=f=>pruefe(!gitWeiter || (f.autor.id===ich && f.kopf),'Bitte die aktuelle eigene Fassung wählen.',409)
      const f=await holen()
      pruefeKopf(f)
      pruefe(f.basis===basis,'Bitte die Fassung mit derselben Codebasis öffnen.',409)
      const paket=f.patch?fremdeFassung(f.patch):null
      const fotos=paket?await probe(paket,f.ansicht,AbortSignal.timeout(100000)):null
      pruefeKopf(await holen())
      unveraendert()
      importiert={paket,fotos,gitVon:f.commit,gitWeiter,gitZweig:f.zweig,familien:[],
        titel:f.titel,inhalt:f.inhalt,autor:f.autor.name,ansicht:f.ansicht}
    }
    if(!importiert?.gitVon) pruefe(!ansicht().veraltet,'Stand veraltet. Bitte zuerst neu ansetzen.',409)
    if(!privat) aktuell()
    // Nur ein lokal rekonstruierter und neu geprüfter Stand darf die
    // private Kopie ersetzen. Dieser Aufruf existiert nicht im Web-Schema.
    if(importiert && (arbeitsplatz || importiert.gitVon)) {
      pruefe(!s.geteilt,'Bitte die lokale Übergabe zuerst beenden.',409)
      const {paket,fotos,quelle,titel,autor,ansicht:bereich}=importiert
      arbeitsplatz?.sichern(paket.neu)
      ablegen(s)
      s.basis=basis
      s.letzte=null
      s.beitraege=false
      s.stand=eintrag(daten,z).stand
      const git={gitVon:importiert.gitVon,gitWeiter:importiert.gitWeiter,gitZweig:importiert.gitZweig}
      if(!paket) {
        s.gitText={...git,titel,inhalt:importiert.inhalt}
        return notiz('Vorschlag von '+autor+' als Grundlage gewählt')
      }
      s.entwurf={art:'aenderung',...git,gitGeteilt:importiert.gitVon,text:titel,wer:autor,name:'Übernommen',ansicht:bereich,
        kennung:paket.kennung,patch:paket.patch,dateien:paket.dateien,quelle,auftrag:'',
        familien:importiert.familien,nummer:++s.nummer,basis,stand:s.stand,beitraege:false,
        sichtbar:['schmal','breit'].filter(f=>fotos[f+'vorher']!==fotos[f+'nachher'])}
      satz(s,wer,'Fassung von '+autor+' übernommen')
      buch.speichern(k,s,fotos)
      return ansicht()
    }
    if(z.aktion==='git-teilen') {
      const e=s.entwurf
      pruefe(z.git && z.abgabe && vorschlaege && chef,'Bitte den privaten Entwurf öffnen.',403)
      pruefe(e && !s.antwort && e.kennung===z.kennung && !e.gitGeteilt,'Bitte überprüfe den aktuellen Entwurf.',409)
      return vorschlaege({id:z.id,aktion:'einreichen',...z.abgabe,patch:e.patch,ansicht:e.ansicht,
        von:e.gitVon,zweig:e.gitWeiter?e.gitZweig:undefined,gegen:'ausgang'},profil,sitzung,
        ergebnis=>{unveraendert();buch.verbinden(k,s,ergebnis)})
    }
    if(z.aktion==='behalten') {
      pruefe(s.antwort && s.entwurf && z.kennung===s.entwurf.kennung,'Bitte den aktuellen Entwurf öffnen.',409)
      s.antwort=null
      s.letzte=null
      s.fehler=''
      return notiz('Nachbesserung zurückgenommen · Fassung '+s.entwurf.nummer+' behalten')
    }
    if(z.aktion==='wiederherstellen') {
      const v=s.frueher.find(e=>e.kennung===z.kennung)
      pruefe(v && v.stand===bezugsstand(ein.e,v.beitraege) && v.basis===basis,'Diese Fassung passt nicht mehr.',409)
      ablegen(s)
      s.letzte=null
      s.stand=v.stand
      s.beitraege=!!v.beitraege
      s.entwurf=v
      s.frueher=s.frueher.filter(e=>e.kennung!==v.kennung)
      return notiz('Fassung '+v.nummer+' wiederhergestellt')
    }
    if(['bestaetigen','export'].includes(z.aktion)) {
      const e=s.entwurf
      pruefe(e && chef && z.kennung===e.kennung,'Nur der Auftraggeber kann diesen Stand übernehmen.',403)
      pruefe(s.pruefung?.art==='geprueft' && s.pruefung.kennung===e.kennung,'Eine unabhängige Gegenprüfung fehlt.',409)
      pruefe(!s.antwort,'Bitte zunächst die offene Rückfrage klären.',409)
      await anwendbar(e.patch,AbortSignal.timeout(8000))
      unveraendert()
      aktuell()
      if(z.aktion==='export') {
        pruefe(s.bestaetigt?.kennung===e.kennung,'Bitte die Fassung zuerst selbst bestätigen.',409)
        return {patch:e.patch,kennung:e.kennung}
      }
      arbeitsplatz?.bestaetigen(e,s.pruefung,z.grund)
      s.bestaetigt={wer,kennung:e.kennung,zeit:Date.now()}
      return notiz('Fassung '+e.nummer+' zur lokalen Übergabe bestätigt')
    }
    pruefe(['vorbereiten','start'].includes(z.aktion),'Unbekannte Aktion.')
    pruefe(s.anzahl<s.limit,'Limit erreicht. Es wurde kein Modell aufgerufen.',409)
    const m=modellInfo(z.modell)
    pruefe(m && (m.lokal||chef),'Nur eigene Abos oder lokale Modelle sind zulässig.',403)
    const mit=s.entwurf?!!s.beitraege:z.beitraege
    const aus=vorbereiten(daten,{...z,beitraege:mit},profil,s)
    unveraendert()
    if(z.aktion==='vorbereiten') {
      const id=randomUUID()
      freigaben.set(ich,{id,kennung:aus.kennung,bis:Date.now()+300000})
      return {freigabe:id,prompt:aus.prompt,dateien:aus.dateien,text:aus.text,name:m.name,art:m.art,lokal:!!m.lokal}
    }
    pruefe(!lauf,'Es läuft bereits ein Auftrag auf diesem Rechner. Bitte später erneut versuchen.',409)
    if(!m.lokal || z.freigabe!==undefined) {
      const f=freigaben.get(ich)
      pruefe(f && f.bis>Date.now() && f.kennung===aus.kennung && f.id===z.freigabe,
        'Bitte den genauen Inhalt vor dem Versand erneut prüfen.',409)
      freigaben.delete(ich)
    }
    const job={nr:randomUUID(),abbruch:new AbortController()}
    s.anzahl++
    s.beitraege=mit
    s.stand=eintrag(daten,z,mit).stand
    s.letzte={modell:m.id,art:z.art,wunsch:z.wunsch,ansicht:z.ansicht,beitraege:mit,wer}
    s.lauf={wer,nr:job.nr,name:m.name,modell:z.modell,art:z.art,seit:Date.now(),schritt:arten[z.art]+' erstellen'}
    s.fehler=''
    if(z.art==='kontrolle') s.pruefung=null
    if(!privat) s.bestaetigt=null
    buch.speichern(k,s)
    lauf=job
    job.fertig=arbeiten(k,z,profil,sitzung,aus,job)
    return ansicht()
  }

  return {erlaubt,
    uebernehmen:(z,profil,sitzung,auswahl)=>ausfuehren({...z,aktion:'import'},profil,sitzung,auswahl),
    seite:html=>html.replace('  <script defer src="/os/mitte.js">',
      '  <link rel="stylesheet" href="/os/werkbank.css">\n  <script defer src="/os/werkbank.js"></script>\n  <script defer src="/os/mitte.js">'),
    async befehl(roh,profil,sitzung) {
      const r=eingabe.safeParse(roh)
      if(!r.success) return {status:400,wert:{fehler:'Ungültige Eingabe.'}}
      try {return {status:200,wert:await ausfuehren(r.data,profil,sitzung)}}
      catch(e) {
        return e.vorschlag || e instanceof Hinweis?{status:e.status,wert:{fehler:e.message}}:
          {status:500,wert:{fehler:'Der Auftrag konnte nicht verarbeitet werden.'}}
      }
    },
    schliessen() {geschlossen=true;lauf?.abbruch.abort();freigaben.clear()}
  }
}
