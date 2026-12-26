// Das gemeinsame Protokoll kennt nur einen Arbeitsauftrag und ausdrücklich
// geteilte Stände. Threads, private Anweisungen und Arbeitsordner bleiben lokal.
import {randomUUID,randomBytes} from 'node:crypto'
import {z} from 'zod'
import {basis,ansichten,fremdeFassung,hash} from '../quellen.mjs'
import {pruefe} from '../modelle.mjs'
import {eintrag} from '../auftrag.mjs'
import {aktuell} from '../probe.mjs'

export const schluessel=()=>randomBytes(32).toString('base64url')
export const id=z.uuid()
export const code=z.string().regex(/^[A-Za-z0-9_-]{43}$/)
export const abdruck=z.string().regex(/^[a-f0-9]{64}$/)
const zeile=z.string().trim().min(1).max(100).regex(/^[^\u0000-\u001f\u007f<>]+$/)
const familien=z.array(z.enum(['openai','gemini','qwen'])).min(1).max(3).refine(a=>new Set(a).size===a.length)
export const anzeigename=zeile.max(40)
const aufgabe=z.strictObject({id:z.string().regex(/^[a-z0-9-]{1,120}$/),titel:z.string().trim().min(1).max(256),inhalt:z.string().max(12000),nummer:z.int().nonnegative()})
const person=z.strictObject({id,name:anzeigename,leitung:z.boolean()})
const kopf=z.strictObject({id,autor:id,name:anzeigename,titel:zeile,kennung:abdruck,familien,von:id.nullable(),zeit:z.int()})
export const fassung=kopf.extend({patch:z.string().max(40000)})
const wahl=z.strictObject({id,kennung:abdruck,zeit:z.int(),pruefer:zeile,grund:z.string().max(280)})
export const uebersicht=z.strictObject({
  raum:id,runde:z.int().positive(),basis:abdruck,stand:abdruck,ansicht:z.enum(Object.keys(ansichten)),ich:id,
  aufgabe,mitglieder:z.array(person).max(32),fassungen:z.array(kopf).max(100),wahl:wahl.nullable()
})
export const teilen=z.strictObject({stand:abdruck,basis:abdruck,titel:zeile,kennung:abdruck,familien,patch:z.string().min(1).max(40000),von:id.nullable()})
export const werkzeuge={
  aufgabe_lesen:{titel:'Auftrag und geteilte Fassungen lesen',eingabe:z.strictObject({}),ausgabe:uebersicht},
  fassung_lesen:{titel:'Eine geteilte Fassung lesen',eingabe:z.strictObject({id}),ausgabe:fassung},
  fassung_teilen:{titel:'Einen eigenen Entwurf unveränderlich teilen',eingabe:teilen,ausgabe:kopf}
}

export function oeffentlicherText(daten,kennung) {
  const {e}=eintrag(daten,{id:kennung,seite:'aufgabe'})
  const wert=aufgabe.safeParse({id:e.id,nummer:e.nummer??0,titel:e.titel,
    inhalt:(e.inhalt??'').replace(/(?:bild|video):[\da-f]{16}/gi,'[Anhang]')})
  pruefe(wert.success,'Bitte Titel und Beschreibung kürzen. Geteilt werden höchstens 12.000 Zeichen.')
  return wert.data
}
export const standVon=a=>hash(JSON.stringify([a.id,a.nummer,a.titel,a.inhalt]))
export function pruefeStand(info) {
  pruefe(info.basis===basis && info.stand===standVon(info.aufgabe),'Andere Quelltext- oder Aufgabenfassung. Bitte denselben Projektstand verwenden.',409)
  return info
}
export function pruefeFassung(f) {
  pruefe(hash(basis+f.patch)===f.kennung,'Geänderte Fassung. Bitte erneut laden.',409)
  return fremdeFassung(f.patch)
}

const dauer=30*24*60*60*1000
const sichtbar=p=>({id:p.id,name:p.name,leitung:!!p.leitung})
const meta=f=>({id:f.id,autor:f.autor,name:f.name,titel:f.titel,kennung:f.kennung,
  familien:JSON.parse(f.familien),von:f.von,zeit:f.zeit})

export function raeume(db,lesen) {
  db.exec(`CREATE TABLE IF NOT EXISTS ki_raum(
    id TEXT PRIMARY KEY,aufgabe TEXT NOT NULL,stand TEXT NOT NULL,basis TEXT NOT NULL,ansicht TEXT NOT NULL,
    wahl TEXT
  );
  CREATE TABLE IF NOT EXISTS ki_mitglied(
    id TEXT PRIMARY KEY,raum TEXT NOT NULL,name TEXT NOT NULL,leitung INTEGER NOT NULL,
    ticket TEXT UNIQUE,bis INTEGER,zugang TEXT UNIQUE,aktiv INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ki_antwort(
    ticket TEXT PRIMARY KEY,mitglied TEXT NOT NULL,bis INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ki_fassung(
    id TEXT PRIMARY KEY,raum TEXT NOT NULL,autor TEXT NOT NULL,name TEXT NOT NULL,titel TEXT NOT NULL,
    kennung TEXT NOT NULL,patch TEXT NOT NULL,von TEXT,zeit INTEGER NOT NULL,familien TEXT NOT NULL,
    UNIQUE(raum,autor,kennung)
  );`)
  // Der Zwischenschritt 1e079e4 begrenzte dieselbe Aufgabe auf eine
  // offene Runde. Nur den daraus abgeleiteten Index aufheben; alle
  // Räume, Mitglieder, Einladungen und Fassungen bleiben erhalten.
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND tbl_name='ki_raum' AND name='ki_offene_runde'").get())
    db.exec('DROP INDEX ki_offene_runde')
  const laden=r=>db.prepare('SELECT rowid AS runde,* FROM ki_raum WHERE id=?').get(r)
  const person=p=>db.prepare('SELECT * FROM ki_mitglied WHERE id=?').get(p)
  const mitglieder=r=>db.prepare('SELECT * FROM ki_mitglied WHERE raum=? AND aktiv=1 AND (bis IS NULL OR bis>?)').all(r,Date.now())
  const finde=(r,f)=>db.prepare('SELECT * FROM ki_fassung WHERE raum=? AND id=?').get(r,f)
  const arbeitsstand=r=>{
    const a=oeffentlicherText(lesen(),r.aufgabe)
    pruefe(r.stand===standVon(a)&&r.basis===basis,'Die Aufgabe oder der Quellstand hat sich geändert. Bitte einen neuen Arbeitsraum öffnen.',409)
    return a
  }
  function neu(r,name,leitung,ticket=null) {
    const bisher=mitglieder(r)
    pruefe(bisher.length<32,'Die Runde ist voll.')
    const vergeben=db.prepare('SELECT DISTINCT name FROM ki_fassung WHERE raum=?').all(r)
    pruefe(![...bisher,...vergeben].some(p=>p.name.toLowerCase()===name.toLowerCase()),'Dieser Name ist bereits vergeben.')
    const p=randomUUID()
    db.prepare('INSERT INTO ki_mitglied VALUES (?,?,?,?,?,?,NULL,1)').run(p,r,name,Number(leitung),
      ticket?hash(ticket):null,ticket?Date.now()+15*60*1000:null)
    return p
  }
  function leitung(p) {
    const m=person(p)
    pruefe(m?.leitung && m.aktiv,'Nur die Leitung darf das entscheiden.',403)
    return laden(m.raum)
  }
  function zugriff(id) {
    const m=person(id)
    pruefe(m?.aktiv && !m.ticket && (!m.bis||m.bis>Date.now()),'Kein Zugriff mehr auf diesen Arbeitsraum.',403)
    return m
  }
  function aufruf(p,aktion,werte) {
    const m=zugriff(p),r=laden(m.raum)
    const a=arbeitsstand(r)
    const args=werkzeuge[aktion].eingabe.parse(werte)
    if(aktion==='aufgabe_lesen') {
      const liste=db.prepare('SELECT id,autor,name,titel,kennung,von,zeit,familien FROM ki_fassung WHERE raum=? ORDER BY zeit DESC,rowid DESC').all(r.id)
      return {raum:r.id,runde:r.runde,basis,stand:r.stand,ansicht:r.ansicht,ich:m.id,aufgabe:a,
        mitglieder:mitglieder(r.id).filter(k=>!k.ticket).map(sichtbar),fassungen:liste.map(meta),wahl:JSON.parse(r.wahl)}
    }
    if(aktion==='fassung_lesen') {
      const f=finde(r.id,args.id)
      pruefe(f,'Diese Fassung gehört nicht zum Arbeitsraum.',404)
      return {...meta(f),patch:f.patch}
    }
    pruefe(aktion==='fassung_teilen' && args.stand===r.stand && args.basis===basis,'Falsche Ausgangsfassung.',409)
    const alt=db.prepare('SELECT * FROM ki_fassung WHERE raum=? AND autor=? AND kennung=?').get(r.id,m.id,args.kennung)
    if(alt) {
      pruefe(alt.von===args.von && alt.familien===JSON.stringify(args.familien),
        'Diesen Patch gibt es bereits mit anderer Herkunft. Bitte im Vergleich prüfen.',409)
      return meta(alt)
    }
    if(args.von) {
      const vor=finde(r.id,args.von)
      pruefe(vor,'Die Vorgängerfassung fehlt.',409)
      pruefe(meta(vor).familien.every(k=>args.familien.includes(k)),'Frühere Autorenfamilien dürfen nicht entfallen.',409)
    }
    pruefe(!r.wahl,'Eine Fassung ist bereits ausgewählt.',409)
    pruefe(db.prepare('SELECT count(*) n FROM ki_fassung WHERE raum=?').get(r.id).n<100,'Der Raum enthält schon 100 Fassungen.')
    aktuell()
    pruefeFassung(args)
    const f={id:randomUUID(),autor:m.id,name:m.name,titel:args.titel,kennung:args.kennung,familien:JSON.stringify(args.familien),von:args.von,zeit:Date.now()}
    db.prepare('INSERT INTO ki_fassung VALUES (?,?,?,?,?,?,?,?,?,?)').run(f.id,r.id,m.id,m.name,f.titel,f.kennung,args.patch,f.von,f.zeit,f.familien)
    return meta(f)
  }
  return {
    aufruf,
    eroeffnen(kennung,name,ansicht,stand) {
      aktuell()
      const a=oeffentlicherText(lesen(),kennung)
      pruefe(stand===standVon(a),'Die Aufgabe wurde inzwischen geändert.',409)
      // Eine ausdrücklich neue Runde erbt weder Personen noch Einladungen.
      const r=randomUUID()
      db.exec('BEGIN IMMEDIATE')
      try {
        db.prepare('INSERT INTO ki_raum VALUES (?,?,?,?,?,NULL)').run(r,kennung,stand,basis,ansicht)
        const id=neu(r,name,true)
        db.exec('COMMIT')
        return id
      } catch(e) {db.exec('ROLLBACK');throw e}
    },
    einladen(p,name,lokal=false) {
      const r=leitung(p)
      arbeitsstand(r)
      pruefe(!r.wahl,'Diese Runde wurde bereits abgeschlossen.',409)
      const ticket=lokal?null:schluessel()
      const id=neu(r.id,name,false,ticket)
      return {ticket,id}
    },
    beitreten(ticket,zugang,ausgang) {
      pruefe(ausgang===basis,'Andere Basis. Die Einladung ist weiterhin gültig.',409)
      const finger=hash(ticket),wert=hash(zugang)
      let m=db.prepare('SELECT * FROM ki_mitglied WHERE ticket=? AND aktiv=1 AND bis>?').get(finger,Date.now())
      if(!m) {
        // Eine verlorene Antwort darf nur vom selben Gerät mit dem schon
        // vor dem ersten Versuch erzeugten eigenen Schlüssel abgeholt werden.
        m=db.prepare(`SELECT m.* FROM ki_antwort a JOIN ki_mitglied m ON m.id=a.mitglied
          WHERE a.ticket=? AND a.bis>? AND m.zugang=? AND m.aktiv=1`).get(finger,Date.now(),wert)
        pruefe(m,'Ungültige, abgelaufene oder schon benutzte Einladung.',403)
      } else {
        arbeitsstand(laden(m.raum))
        db.exec('BEGIN IMMEDIATE')
        try {
          const aendern=db.prepare('UPDATE ki_mitglied SET ticket=NULL,zugang=?,bis=? WHERE id=? AND ticket=? AND aktiv=1')
          pruefe(aendern.run(wert,Date.now()+dauer,m.id,finger).changes===1,'Einladung bereits verbraucht.',409)
          db.prepare('INSERT INTO ki_antwort VALUES (?,?,?)').run(finger,m.id,m.bis)
          db.exec('COMMIT')
        } catch(e) {db.exec('ROLLBACK');throw e}
      }
      return {id:m.id,raum:m.raum}
    },
    berechtigt(geheim) {
      const m=db.prepare('SELECT id FROM ki_mitglied WHERE zugang=?').get(hash(geheim))
      return zugriff(m?.id??'').id
    },
    widerrufen(p,ziel) {
      const r=leitung(p)
      pruefe(db.prepare('UPDATE ki_mitglied SET aktiv=0,zugang=NULL,ticket=NULL WHERE id=? AND raum=? AND leitung=0 AND aktiv=1')
        .run(ziel,r.id).changes===1,'Kein widerrufbarer Zugang.',404)
    },
    einladungen(p){return mitglieder(leitung(p).id).filter(m=>m.ticket).map(sichtbar)},
    waehlen(p,id,kennung,pruefer,grund='') {
      const r=leitung(p)
      arbeitsstand(r)
      const f=finde(r.id,id)
      pruefe(f && f.kennung===kennung,'Bitte die angezeigte Fassung erneut prüfen.',409)
      const neu={id,kennung,zeit:Date.now(),pruefer,grund}
      if(r.wahl) {
        const alt=JSON.parse(r.wahl)
        pruefe(alt.id===id,'Eine andere Fassung ist bereits gewählt.',409)
        return alt
      }
      pruefe(db.prepare('UPDATE ki_raum SET wahl=? WHERE id=? AND wahl IS NULL').run(JSON.stringify(neu),r.id).changes===1,
        'Auswahl wurde geändert.',409)
      return neu
    }
  }
}
