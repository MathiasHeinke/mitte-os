// Je Verbindung ein eigener privater Arbeitsstand. Nur die drei expliziten
// Raum-Werkzeuge sprechen zwischen Geräten; der Codex läuft immer hier.
import {mkdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {anbieter,Hinweis,pruefe,modellInfo} from '../modelle.mjs'
import {basis,ansichten,empfehlung,rekonstruktion,hash} from '../quellen.mjs'
import {bildprobe,aktuell} from '../probe.mjs'
import {werkbank} from '../werkbank.mjs'
import {anbieten,aufrufen,beitreten} from './mcp.mjs'
import {schluessel,raeume,pruefeStand,pruefeFassung,standVon,oeffentlicherText,anzeigename,id,abdruck,teilen} from './raum.mjs'
import {arbeitskopie} from './arbeitskopie.mjs'
import {codexLauf} from './codex.mjs'

const auftrag=z.strictObject({
  aktion:z.literal('parallel'),op:z.enum(['liste','neu','beitreten','stand','einladen','zweitprofil','widerrufen',
    'privat','teilen','ansehen','uebernehmen','einzelarbeit']),
  id:z.string().regex(/^[a-z0-9-]{1,120}$/),platz:id.optional(),stand:abdruck.optional(),
  ansicht:z.enum(Object.keys(ansichten)).optional(),name:anzeigename.optional(),tunnel:z.int().min(1024).max(65535).optional(),einladung:z.string().max(4096).optional(),
  titel:teilen.shape.titel.optional(),kennung:abdruck.optional(),ziel:id.optional(),version:z.int().nonnegative().optional(),
  befehl:z.record(z.string(),z.unknown()).optional()
})
const erlaubt=new Set(['stand','modelle','vorbereiten','start','stoppen','bilder','bestaetigen','export',
  'zuruecklegen','wiederherstellen','behalten','limit'])
const zustand='Die Ansicht ist nicht mehr aktuell. Bitte neu laden.'

export function mitTeam(api,{ordner,konten,modelle=anbieter(),probe=bildprobe,codex=codexLauf,fluechtig=false}) {
  const {db,lesen,mitglieder}=api
  // Der normale lokale Entwurf nutzt dieselbe Codex-Schnittstelle wie
  // die früheren Testprofile. Keine Anmeldedaten im gemeinsamen Dienst.
  const einzelmodelle={
    auswahl:(...args)=>modelle.auswahl(...args),
    async rufen(id,prompt,signal,art,kontext) {
      if(art!=='entwurf' || modellInfo(id)?.familie!=='openai')
        return modelle.rufen(id,prompt,signal,art,kontext)
      const kopie=arbeitskopie(join(ordner,'entwurf'),rekonstruktion(kontext.entwurf))
      return codex({id,prompt,signal,ordner:kopie,sitzung:kontext.sitzung,art,fluechtig,
        auswahl:kontext.auswahl,quelle:kontext.quelle,schritt:()=>{}})
    }
  }
  const einzeln=werkbank(api,{konten,modelle:einzelmodelle,probe})
  const raum=raeume(db,lesen)
  const pfad=join(ordner,'parallel')
  mkdirSync(pfad,{recursive:true,mode:0o700})
  const plaetze=new Map()
  let netz,port,geschlossen=false,netzfehler=''
  const netzStart=()=>netz??=anbieten(pfad,raum).then(n=>{
    port=n.port
    netzfehler=n.vorher?'Neuer Port '+n.port+' statt '+n.vorher+'. Bitte bestehende Tunnel auf das neue Ziel umstellen.':''
    return n
  }).catch(e=>{
    netz=null;netzfehler='Der bisherige Anschluss ist nicht verfügbar. Lokales Arbeiten bleibt möglich.'
    throw e
  })
  const lokal=profil=>profil.id===konten.values().next().value
  db.exec(`CREATE TABLE IF NOT EXISTS ki_platz(
    id TEXT PRIMARY KEY,profil INTEGER NOT NULL,anker TEXT NOT NULL,raum TEXT NOT NULL,
    titel TEXT NOT NULL,verbindung TEXT,leitung INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ki_versuch(
    profil INTEGER NOT NULL, einladung TEXT NOT NULL, zugang TEXT, PRIMARY KEY(profil,einladung)
  )`)
  db.exec(`CREATE TABLE IF NOT EXISTS ki_abgabe(
    platz TEXT NOT NULL,nummer INTEGER NOT NULL,kennung TEXT NOT NULL,verweis TEXT NOT NULL,
    PRIMARY KEY (platz,nummer)
  )`)
  const abgabe=db.prepare('SELECT kennung,verweis FROM ki_abgabe WHERE platz=? AND nummer=?')
  const merke=(info,profil,anker,verbindung=null)=>{
    const leitung=info.mitglieder.find(p=>p.id===info.ich)?.leitung && !verbindung
    const gespeichert=db.prepare('INSERT OR IGNORE INTO ki_platz VALUES(?,?,?,?,?,?,?)').run(
      info.ich,profil,anker,info.raum,'Runde '+info.runde+' · '+info.aufgabe.titel,verbindung?JSON.stringify({...verbindung,stand:info.stand,ansicht:info.ansicht}):null,Number(!!leitung))
    pruefe(gespeichert.changes===1,'Diese Mitgliedschaft gehört bereits zu einem anderen Arbeitsplatz.',409)
    return {platz:info.ich}
  }
  const finde=(z,profil)=>{
    const platz=db.prepare('SELECT * FROM ki_platz WHERE id=? AND profil=? AND (anker=? OR verbindung IS NOT NULL)').get(z.platz??'',profil.id,z.id)
    pruefe(platz,'Kein Zugriff auf diese Arbeitskopie.',403)
    return platz
  }
  function lokalerPlatz(p,profil,anker) {
    return merke(raum.aufruf(p,'aufgabe_lesen',{}),profil,anker)
  }
  async function gemeinsam(p,werkzeug,werte={}) {
    return p.verbindung?aufrufen(JSON.parse(p.verbindung),werkzeug,werte):raum.aufruf(p.id,werkzeug,werte)
  }
  async function status(p) {
    const info=pruefeStand(await gemeinsam(p,'aufgabe_lesen'))
    if(p.verbindung) {
      const alt=JSON.parse(p.verbindung)
      pruefe(!alt.stand || alt.stand===info.stand && alt.ansicht===info.ansicht,'Die verknüpfte Aufgabe hat sich geändert.',409)
    }
    pruefe(info.ich===p.id && info.raum===p.raum && info.mitglieder.some(m=>m.id===p.id),
      'Die Verbindung gehört nicht zu diesem Arbeitsraum.',403)
    return info
  }

  function rundenbild(p,u,profil) {
    return {...u,leitung:!!p.leitung,port:p.leitung?port:undefined,netzfehler:p.leitung?netzfehler:'',
      einladungen:p.leitung?raum.einladungen(p.id):[],zweitprofil:p.leitung && konten.size>1?
        mitglieder().find(m=>konten.has(m.konto)&&m.konto!==profil.id)?.name:null}
  }

  function arbeitsplatz(p,info,profil) {
    if(plaetze.has(p.id)) return plaetze.get(p.id)
    const verzeichnis=join(pfad,p.id)
    mkdirSync(verzeichnis,{recursive:true,mode:0o700})
    const eigen=new DatabaseSync(join(verzeichnis,'privat.sqlite'))
    const quelle={...info.aufgabe,kommentare:[]}
    const person=info.mitglieder.find(k=>k.id===p.id)
    const ich={id:profil.id,name:person.name}
    const abo=lokal(profil)
    const sicher=neu=>arbeitskopie(verzeichnis,neu)
    const rolle={sichern:sicher,bestaetigen(e,pruefung,grund){
      pruefe(p.leitung && !e.familien.includes(modellInfo(pruefung.modell)?.familie),'Nur die Leitung darf nach einer unabhängigen Prüfung auswählen.',403)
      const u=raum.aufruf(p.id,'aufgabe_lesen',{})
      const f=gewaehlteFassung(u,e)
      pruefe(f,'Teile zuerst die zu prüfende Fassung.',409)
      pruefe(!f.familien.includes(modellInfo(pruefung.modell)?.familie),'An der Fassung beteiligte Modellfamilie.',409)
      raum.waehlen(p.id,f.id,e.kennung,pruefung.name,grund)
    }}
    let fortschritt=''
    const dienste={
      auswahl:async(_online,neu)=>(await modelle.auswahl(abo,neu)).filter(m=>
        m.familie==='qwen'||abo&&(m.familie==='openai'||p.leitung&&m.id==='neon')),
      async rufen(modell,prompt,signal,art,kontext) {
        const m=modellInfo(modell)
        pruefe(m && (m.lokal||abo),'Keine Abo-Freigabe in diesem Profil.',403)
        if(m.familie!=='openai') return modelle.rufen(modell,prompt,signal,art)
        fortschritt='Deinen Codex verbinden'
        try {
          const ort=sicher(rekonstruktion(kontext.entwurf))
          return await codex({id:modell,prompt,signal,ordner:ort,sitzung:art==='kontrolle'?null:kontext.sitzung,art,fluechtig:fluechtig||art==='kontrolle',auswahl:kontext.auswahl,quelle:kontext.quelle,
            schritt:text=>{fortschritt=text}})
        } finally {fortschritt=''}
      }
    }
    const arbeit=werkbank({db:eigen,lesen:()=>({aufgaben:[quelle]}),mitglieder:()=>[
      {konto:ich.id,name:ich.name,status:'aktiv'}]},{konten:new Set([ich.id]),probe,modelle:dienste,arbeitsplatz:rolle})
    const ziel={seite:'aufgabe',id:quelle.id,art:'entwurf',ansicht:info.ansicht}
    const platz={arbeit,ich,ziel,abo,stand:info.stand,bilder:new Map(),fortschritt:()=>fortschritt,
      schliessen:()=>{arbeit.schliessen();eigen.close()}}
    plaetze.set(p.id,platz)
    return platz
  }

  function gewaehlteFassung(u,e) {
    if(!e) return
    const id=e.quelle??abgabe.get(u.ich,e.nummer)?.verweis
    return u.fassungen.find(f=>f.kennung===e.kennung && f.id===id)
  }

  async function privat(platz,b,sitzung) {
    const r=await platz.arbeit.befehl({...b,seite:'aufgabe',id:platz.ziel.id},platz.ich,sitzung)
    if(r.status!==200) throw new Hinweis(r.wert.fehler,r.status)
    return r.wert
  }

  async function fuerApp(p,u,z,platz,sitzung) {
    const b=z.befehl
    pruefe(b && erlaubt.has(b.aktion) && ['entwurf','kontrolle'].includes(b.art) && !b.beitraege,
      'Aktion ist für die parallele Arbeit nicht verfügbar.',403)
    if(['start','vorbereiten'].includes(b.aktion)) {
      pruefe(!u.wahl,'Diese Runde hat bereits eine Auswahl. Öffne eine neue Runde.',409)
      const m=modellInfo(b.modell)
      pruefe(b.ansicht===u.ansicht && m && (m.lokal||platz.abo),'Ansicht oder Modell nicht freigegeben.',403)
      if(b.art==='kontrolle') {
        const s=await privat(platz,{...platz.ziel,aktion:'stand'},sitzung)
        const geteilt=gewaehlteFassung(u,s.entwurf)
        pruefe(p.leitung && m.id!=='apple' && geteilt && !geteilt.familien.includes(m.familie),
          'Die Leitung prüft mit einer unbeteiligten Modellfamilie.',403)
      } else pruefe(['openai','qwen'].includes(m.familie),'Bitte ein Autorenmodell wählen.')
    }
    if(u.wahl && !['stand','modelle','bilder','export','bestaetigen'].includes(b.aktion))
      throw new Hinweis('Diese Runde wurde bereits abgeschlossen.',409)
    if(['bestaetigen','export'].includes(b.aktion)) pruefe(p.leitung,'Nur die Leitung darf diese Fassung auswählen.',403)
    const s=await privat(platz,b,sitzung)
    if(b.aktion==='stand'||s?.fuehrung) {
      s.vorschlag=u.ansicht
      if(s.entwurf) s.entwurf.geteilt=gewaehlteFassung(u,s.entwurf)?.id
      if(s.lauf && platz.fortschritt()) s.lauf.schritt=platz.fortschritt()
    }
    return s
  }

  async function ausfuehren(z,profil,sitzung) {
    const gueltig=()=>pruefe(!geschlossen && sitzung() && konten.has(profil.id),'Lokale Sitzung abgelaufen.',401)
    gueltig()
    const a=oeffentlicherText(lesen(),z.id)
    if(z.op==='liste') {
      const liste=db.prepare(`SELECT p.id,p.titel,p.leitung,p.anker,r.wahl IS NOT NULL AS abgeschlossen
        FROM ki_platz p LEFT JOIN ki_raum r ON p.raum=r.id LEFT JOIN ki_mitglied m ON p.id=m.id
        WHERE p.profil=? AND (p.anker=? OR p.verbindung IS NOT NULL) AND (m.id IS NULL OR m.aktiv=1)
        ORDER BY p.rowid DESC`).all(profil.id,z.id)
      return {liste,aufgabe:a,stand:standVon(a),ansicht:empfehlung(a.titel),eigen:lokal(profil),
        ansichten:Object.entries(ansichten).map(([id,[name]])=>({id,name}))}
    }
    if(z.op==='neu') {
      pruefe(lokal(profil) && z.name && z.ansicht,'Nur das erste lokale Profil kann eine Runde eröffnen.',403)
      return lokalerPlatz(raum.eroeffnen(z.id,z.name,z.ansicht,z.stand),profil.id,z.id)
    }
    if(z.op==='beitreten') {
      pruefe(lokal(profil) && z.einladung,'Bitte eine gültige Einladung im eigenen Profil verwenden.',403)
      const finger=hash(z.einladung)
      const versuch=db.prepare('SELECT zugang FROM ki_versuch WHERE profil=? AND einladung=?').get(profil.id,finger)
      pruefe(!versuch || versuch.zugang,'Diese Einladung wurde bereits verwendet.',403)
      const zugang=versuch?.zugang??schluessel()
      if(!versuch) db.prepare('INSERT INTO ki_versuch VALUES(?,?,?)').run(profil.id,finger,zugang)
      const v=await beitreten(z.einladung,{tunnel:z.tunnel,zugang})
      const info=await status({id:v.id,raum:v.raum,verbindung:JSON.stringify(v)})
      gueltig()
      const platz=merke(info,profil.id,z.id,v)
      db.prepare('UPDATE ki_versuch SET zugang=NULL WHERE profil=? AND einladung=?').run(profil.id,finger)
      return platz
    }
    const p=finde(z,profil)
    if(z.op==='widerrufen') {
      pruefe(p.leitung && z.ziel,'Nur die Leitung kann den Zugriff beenden.',403)
      raum.widerrufen(p.id,z.ziel)
      return {}
    }
    // Ein eigener Stopp muss auch bei ausgefallenem Host möglich sein.
    if(z.op==='privat' && z.befehl?.aktion==='stoppen') {
      const alt=plaetze.get(p.id)
      pruefe(alt,'Der Lauf ist bereits beendet.',409)
      return privat(alt,{...alt.ziel,aktion:'stoppen',kennung:z.befehl.kennung,version:z.befehl.version},sitzung)
    }
    const u=await status(p)
    gueltig()
    if(z.op==='stand') return rundenbild(p,u,profil)
    if(z.op==='einladen'||z.op==='zweitprofil') {
      pruefe(p.leitung,'Nur die Leitung darf einladen.',403)
      if(z.op==='zweitprofil') {
        const gast=mitglieder().find(m=>konten.has(m.konto)&&m.konto!==profil.id)
        pruefe(gast,'Kein zweites Profil.')
        const m=raum.einladen(p.id,gast.name,true)
        lokalerPlatz(m.id,gast.konto,z.id)
        return {}
      }
      pruefe(z.name,'Bitte den Namen des Mitglieds eingeben.')
      const server=await netzStart()
      gueltig()
      const m=raum.einladen(p.id,z.name)
      return {einladung:server.einladung(m.ticket),port:server.port}
    }
    const platz=arbeitsplatz(p,u,profil)
    pruefe(platz.stand===u.stand,'Stand verändert.',409)
    if(z.op==='privat') {
      const wert=await fuerApp(p,u,z,platz,sitzung)
      if(z.befehl.aktion==='stand') wert.runde=rundenbild(p,u,profil)
      return wert
    }
    const s=await privat(platz,{...platz.ziel,aktion:'stand'},sitzung)
    if(z.op==='teilen') {
      const e=s.entwurf
      pruefe(e && s.version===z.version && !s.veraltet && !s.lauf && z.kennung===e.kennung && !e.quelle,zustand,409)
      // Zwei privat entstandene Fassungen können bytegleich sein, ohne
      // denselben Ursprung zu haben. Deshalb nach privater Nummer zuordnen.
      const eigene=new Map(u.fassungen.filter(f=>f.autor===p.id).map(f=>[f.id,f]))
      let von=e.von??null
      // Vorabstände enthielten nur den Inhaltshash. Damit lässt sich
      // die konkrete Herkunft nicht sicher rekonstruieren.
      pruefe(!e.vorgaenger?.some(n=>!Number.isSafeInteger(n)),
        'Älterer Entwurf ohne eindeutige Herkunft. Bitte im Vergleich eine Grundlage wählen oder neu ansetzen.',409)
      for(const nr of e.vorgaenger??[]) {
        const alt=abgabe.get(p.id,nr)
        if(alt && eigene.get(alt.verweis)?.kennung===alt.kennung) {von=alt.verweis;break}
      }
      const f=await gemeinsam(p,'fassung_teilen',{stand:u.stand,basis,titel:z.titel,patch:e.patch,
        kennung:e.kennung,familien:e.familien,von})
      gueltig()
      pruefe(f.autor===p.id && f.kennung===e.kennung && f.von===von &&
        JSON.stringify(f.familien)===JSON.stringify(e.familien),zustand,409)
      db.prepare('INSERT OR IGNORE INTO ki_abgabe VALUES(?,?,?,?)').run(p.id,e.nummer,e.kennung,f.id)
      pruefe(abgabe.get(p.id,e.nummer)?.verweis===f.id,zustand,409)
      return f
    }
    pruefe(['uebernehmen','ansehen','einzelarbeit'].includes(z.op) && !s.lauf && (!u.wahl||z.op==='ansehen'),zustand,409)
    let f
    if(z.op==='einzelarbeit') {
      pruefe(p.leitung && !p.verbindung && u.aufgabe.id===z.id,'Nur die eigene Ausgangsaufgabe ist verfügbar.',403)
      const r=await einzeln.befehl({...platz.ziel,aktion:'stand'},profil,sitzung)
      const e=r.wert?.entwurf
      pruefe(e && !r.wert.veraltet && !r.wert.lauf && e.ansicht===u.ansicht && e.wer===profil.name,
        'Keine passende eigene Fassung aus der Einzelarbeit.',409)
      f={titel:'Eigene Einzelarbeit',name:profil.name,patch:e.patch,kennung:e.kennung,familien:e.familien,id:null}
    } else {
      pruefe(z.ziel && u.fassungen.some(f=>f.id===z.ziel && f.kennung===z.kennung),zustand,409)
      f=await gemeinsam(p,'fassung_lesen',{id:z.ziel})
      pruefe(f.kennung===z.kennung && f.id===z.ziel,zustand,409)
    }
    gueltig()
    aktuell()
    const paket=pruefeFassung(f)
    let fotos=platz.bilder.get(f.kennung)
    if(!fotos) {
      fotos=await probe(paket,u.ansicht,AbortSignal.timeout(100000))
      gueltig()
      if(platz.bilder.size>=4) platz.bilder.delete(platz.bilder.keys().next().value)
      platz.bilder.set(f.kennung,fotos)
    }
    const danach=await status(p)
    gueltig()
    if(z.op==='ansehen') return {fotos,patch:paket.patch}
    pruefe(!danach.wahl,'Die Runde wurde während der Prüfung abgeschlossen. Dein Entwurf bleibt erhalten.',409)
    await platz.arbeit.uebernehmen({...platz.ziel,version:z.version},platz.ich,sitzung,
      {paket,fotos,quelle:f.id,familien:f.familien,titel:f.titel,autor:f.name,ansicht:u.ansicht})
    return {}
  }

  return {erlaubt:einzeln.erlaubt,
    async starten() {
      if(existsSync(join(pfad,'konferenz.json'))) await netzStart().catch(()=>{})
    },
    seite:(html,ich)=>einzeln.seite(html).replace('<html lang="de">',lokal({id:ich})?'<html lang="de" data-eigene-ki>':'<html lang="de">').replace('  <script defer src="/os/werkbank.js">',
      '  <link rel="stylesheet" href="/os/parallel.css">\n  <script defer src="/os/parallel.js"></script>\n  <script defer src="/os/werkbank.js">'),
    async befehl(roh,profil,sitzung) {
      if(roh?.aktion!=='parallel') return einzeln.befehl(roh,profil,sitzung)
      const z=auftrag.safeParse(roh)
      if(!z.success) return {status:400,wert:{fehler:'Bitte die Eingaben für den Arbeitsraum prüfen.'}}
      try {return {status:200,wert:await ausfuehren(z.data,profil,sitzung)}}
      catch(e) {return e instanceof Hinweis?{status:e.status,wert:{fehler:e.message}}:
        {status:400,wert:{fehler:'Die Verbindung oder Fassung konnte nicht überprüft werden.'}}}
    },
    schliessen() {
      geschlossen=true
      einzeln.schliessen()
      for(const p of plaetze.values()) p.schliessen()
      netz?.then(n=>n.schliessen()).catch(()=>{})
    }
  }
}
