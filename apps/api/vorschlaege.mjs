// Eine Aufgabe, ein Teilnehmerkreis. App und MCP verwenden dieselben
// Fassungen. Die Zusammenarbeit hat keinen Zugriff auf private KI-Sitzungen.
import { z } from 'zod'
import { ansichten, basis, empfehlung, fremdeFassung, hash, original } from '../ki/quellen.mjs'
import { versionSchreiben, dateiLesen } from './vorschlagsgit.mjs'

const commit=z.string().regex(/^[0-9a-f]{40}$/)
const zeile=z.string().trim().min(1).max(120).regex(/^[^\x00-\x1f\x7f]+$/)
const inhalt=z.string().trim().min(1).max(6000).refine(s=>!s.includes('\0'))
const schreiben={
  stand:z.string().regex(/^[0-9a-f]{64}$/).describe('Aktueller Stand der Aufgabe und Empfänger aus vorschlaege_lesen'),
  vorgang:z.uuid().describe('Pro Aktion eine UUID. Bei Wiederholung dieselbe UUID verwenden.')
}
const person={...schreiben,mitglied:z.int().positive()}
export const befehle={
  liste:z.strictObject({}),einstieg:z.strictObject({}),
  fassung:z.strictObject({commit}),
  quelle:z.strictObject({commit:commit.optional(),datei:z.enum(Object.keys(original)),ab:z.int().positive().default(1)}),
  einreichen:z.strictObject({...schreiben,titel:zeile,inhalt,
    von:commit.optional().describe('Git-Commit des Vorgängers, auch wenn du eine eigene Variante beginnst.'),
    zweig:z.int().positive().optional().describe('Nur für die nächste Fassung deines eigenen Vorschlags. „von“ muss auf die neueste Fassung zeigen.'),
    gegen:z.enum(['ausgang','vorgaenger']).optional().describe('Bei einem Vorgänger mit Code die Basis des Diffs ausdrücklich wählen.'),
    patch:z.string().min(1).max(39999).optional().describe('Git-Diff für apps/web. Ohne Diff bleibt der Code des Vorgängers erhalten.'),
    ansicht:z.enum(Object.keys(ansichten)).optional()}),
  kommentieren:z.strictObject({...schreiben,commit,inhalt}),
  einladen:z.strictObject(person),entfernen:z.strictObject(person),
  auswaehlen:z.strictObject({...schreiben,commit,entscheidung:z.int().nonnegative(),grund:inhalt.max(500)}),
  paket:z.strictObject({})
}
export const werkzeuge={
  vorschlaege_lesen:'liste',fassung_lesen:'fassung',vorschlag_quelltext:'quelle',
  vorschlag_einreichen:'einreichen',fassung_kommentieren:'kommentieren'
}
export const lesend=aktion=>['liste','einstieg','fassung','quelle','paket'].includes(aktion)
export function fordere(ok,text,status=400) {
  if(!ok) throw Object.assign(new Error(text),{status,vorschlag:true})
}
export function eingabe(roh) {
  const {id,aktion,...werte}=roh||{}
  fordere(typeof id==='string' && /^[a-zA-Z0-9_-]{1,120}$/.test(id) &&
    typeof aktion==='string' && Object.hasOwn(befehle,aktion),'Unbekannte Aufgabe oder Aktion.')
  const r=befehle[aktion].safeParse(werte)
  fordere(r.success,'Bitte prüfe die Angaben zum Vorschlag.')
  return {id,aktion,...r.data}
}
function anfang(autor) {
  return {leitung:autor,mitglieder:[autor],kreis:0,fassungen:[],kommentare:[],auswahl:[],vorgaenge:[]}
}
const bezug=a=>hash(JSON.stringify([a.id,a.titel,a.inhalt??'']))
const neuester=(v,zweig)=>v.fassungen.findLast(f=>f.zweig===zweig)
const fassung=(v,c)=>{
  const f=v.fassungen.find(f=>f.commit===c)
  fordere(f,'Diese Fassung gehört nicht zur Aufgabe.',404)
  return f
}
const aktuell=(f,a)=>f.aufgabe===bezug(a) && f.basis===basis
function stand(v,a) {
  return hash(JSON.stringify([bezug(a),basis,v.kreis,v.mitglieder]))
}

// Die Kurzliste enthält weder Änderungen noch die Texte der Rückmeldungen.
async function lesen(v,a,namen,ich,z,paket) {
  const ausgang=v.basis===basis?v.ausgang:undefined
  const name=k=>namen.get(k)||'Ehemaliges Mitglied'
  const person=id=>({id,name:name(id)})
  const meta=f=>({commit:f.commit,eltern:f.eltern,von:f.von,zweig:f.zweig,nummer:f.nummer,
    titel:f.titel,autor:person(f.autor),zeit:f.zeit,aufgabenstand:aktuell(f,a),kopf:neuester(v,f.zweig)===f,
    aktuell:aktuell(f,a) && neuester(v,f.zweig)===f,passend:f.basis===basis,ansicht:f.ansicht,
    code:!!f.patch,kommentare:v.kommentare.filter(k=>k.commit===f.commit).length})
  if(z.aktion==='liste'||z.aktion==='einstieg') return {
    id:a.id,titel:a.titel,inhalt:a.inhalt??'',stand:stand(v,a),basis,ausgang,leitung:v.leitung===ich,
    mitglieder:v.mitglieder.map(person),ich,
    fassungen:v.fassungen.map(meta),auswahl:v.auswahl.map(k=>({...k,wer:person(k.wer),aktuell:meta(fassung(v,k.commit)).aktuell})),
    dateien:Object.keys(original)
  }
  if(z.aktion==='paket') {
    fordere(paket,'Es gibt noch keine geteilte Fassung.',404)
    return {paket}
  }
  if(z.aktion==='quelle') {
    const c=z.commit??ausgang
    const alt=v.quellstaende?.find(q=>q.commit===c)
    const f=c && c!==v.ausgang && !alt?fassung(v,c):null
    const inhalt=c?await dateiLesen(paket,v,c,z.datei):original[z.datei]
    const zeilen=inhalt.split('\n')
    fordere(z.ab<=zeilen.length,'Die Zeilennummer ist zu groß.')
    const ende=Math.min(zeilen.length,z.ab+149)
    return {datei:z.datei,commit:c,basis:alt?.basis??f?.basis??(c?v.basis:basis),ab:z.ab,
      inhalt:zeilen.slice(z.ab-1,ende).join('\n'),weiter_ab:ende<zeilen.length?ende+1:undefined}
  }
  const f=fassung(v,z.commit)
  return {...meta(f),inhalt:f.inhalt,patch:f.patch,basis:f.basis,aufgabentitel:f.aufgabentitel,
    kommentare:v.kommentare.filter(k=>k.commit===f.commit).map(k=>({...k,wer:person(k.wer)}))}
}

async function einreichen(v,a,ich,z,paket) {
  fordere(v.fassungen.length<100,'Für diese Aufgabe sind bereits 100 Fassungen gespeichert.')
  const vorher=z.von?fassung(v,z.von):null
  if(z.zweig) {
    const kopf=neuester(v,z.zweig)
    fordere(kopf?.autor===ich,'Nutze für fremde Vorschläge eine eigene Variante.',403)
    fordere(kopf===vorher,'Es gibt eine neuere Fassung. Vergleiche sie vor dem Teilen.',409)
  }
  fordere(!vorher || vorher.basis===basis,'Andere Codebasis. Bitte die Änderung am neuen Ausgangsstand prüfen.',409)
  fordere(!z.patch || !vorher?.patch || z.gegen,'Wähle die Diff-Basis: ausgang oder vorgaenger.')
  fordere(z.gegen!=='vorgaenger' || vorher,'Bitte die Vorgängerfassung angeben.')
  const patch=z.patch??vorher?.patch
  let aenderung
  if(patch) {
    try {
      const ausgang=z.patch && z.gegen==='vorgaenger' && vorher.patch?fremdeFassung(vorher.patch).neu:original
      aenderung=fremdeFassung(patch,{git:true,ausgang})
    }
    catch {fordere(false,'Der Diff passt nicht zum Ausgangsstand. Prüfe Dateien und Änderungen.',409)}
  }
  const f={titel:z.titel,inhalt:z.inhalt,autor:ich,zeit:Date.now(),von:z.von,
    zweig:z.zweig??v.fassungen.filter(f=>f.nummer===1).length+1,nummer:z.zweig?vorher.nummer+1:1,
    aufgabe:bezug(a),aufgabentitel:a.titel,basis,ansicht:z.ansicht??vorher?.ansicht??empfehlung(a.titel),
    patch:aenderung?.patch}
  fordere(!z.zweig || f.inhalt!==vorher.inhalt || f.patch!==vorher.patch || f.titel!==vorher.titel || f.ansicht!==vorher.ansicht || !aktuell(vorher,a),
    'Dieser Stand ist bereits geteilt.',409)
  const git=await versionSchreiben(paket,v,{id:a.id,titel:a.titel,inhalt:a.inhalt??''},f,aenderung?.neu??original)
  f.commit=git.commit
  f.eltern=git.eltern
  v.fassungen.push(f)
  return {wert:{commit:f.commit,eltern:f.eltern,zweig:f.zweig,nummer:f.nummer},paket:git.paket}
}

export async function bearbeiten({aufgabe:a,autor,namen,profil,verlauf,paket},z) {
  fordere(a?.id===z.id,'Aufgabe nicht gefunden.',404)
  const v=verlauf??anfang(autor)
  const ich=profil.id
  if(z.aktion==='einstieg' && !v.mitglieder.includes(ich)) return {wert:{zugriff:false}}
  fordere(namen.has(ich) && v.mitglieder.includes(ich),'Kein Zugang zu diesen Vorschlägen.',403)
  if(lesend(z.aktion)) return {wert:await lesen(v,a,namen,ich,z,paket)}
  const pruefsumme=hash(JSON.stringify(z))
  const alt=v.vorgaenge.find(k=>k.wer===ich && k.nr===z.vorgang)
  if(alt) {
    fordere(alt.pruefsumme===pruefsumme,'Dieser Vorgang wurde bereits verwendet.',409)
    return {wert:alt.wert}
  }
  fordere(z.stand===stand(v,a),'Aufgabe oder Teilnehmerkreis geändert. Prüfe den neuen Stand.',409)
  fordere(z.aktion==='entfernen' || v.vorgaenge.length<1500,'Für diese Aufgabe sind keine weiteren Einträge möglich.')
  let wert={gespeichert:true}
  if(z.aktion==='einreichen') {
    const neu=await einreichen(v,a,ich,z,paket)
    wert=neu.wert
    paket=neu.paket
  } else if(z.aktion==='kommentieren') {
    fassung(v,z.commit)
    fordere(v.kommentare.length<500,'Die Höchstzahl der Rückmeldungen ist erreicht.')
    v.kommentare.push({commit:z.commit,inhalt:z.inhalt,wer:ich,zeit:Date.now()})
  } else {
    fordere(v.leitung===ich && !profil.freigabe,'Nur die Leitung darf dies in MITTE entscheiden.',403)
    if(z.aktion==='auswaehlen') {
      fordere(z.entscheidung===v.auswahl.length,'Eine andere Entscheidung liegt vor. Bitte aktualisieren.',409)
      const f=fassung(v,z.commit)
      fordere(aktuell(f,a) && f===neuester(v,f.zweig),'Diese Fassung ist nicht mehr aktuell.',409)
      fordere(v.auswahl.at(-1)?.commit!==f.commit,'Diese Fassung wurde bereits ausgewählt.',409)
      v.auswahl.push({wer:ich,zeit:Date.now(),commit:f.commit,grund:z.grund})
    } else {
      const dabei=v.mitglieder.includes(z.mitglied)
      fordere(z.mitglied!==ich,'Die Leitung bleibt in der Aufgabe.')
      if(z.aktion==='einladen') {
        fordere(namen.has(z.mitglied) && !dabei,'Wähle ein weiteres Mitglied.',409)
        v.mitglieder.push(z.mitglied)
      } else {
        fordere(dabei,'Dieses Mitglied ist nicht mehr dabei.',409)
        v.mitglieder=v.mitglieder.filter(k=>k!==z.mitglied)
      }
      v.kreis++
    }
  }
  v.vorgaenge.push({wer:ich,nr:z.vorgang,pruefsumme,wert})
  return {wert,verlauf:v,paket}
}
