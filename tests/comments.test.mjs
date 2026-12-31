import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { validieren } from '../apps/staging/regeln.mjs'
import { lokaleKommentareGueltig } from '../apps/api/kommentare.mjs'
import { benachrichtigungen } from '../apps/api/benachrichtigungen.mjs'
import { ausfuehrlich, durchsuchen, zeile } from '../apps/mcp/darstellung.mjs'
import loeschungen from '../apps/web/geloescht.js'

const mitglieder=['Kai','Lea','Kim'].map((name,i)=>({name,konto:i+1}))
const ich={name:'Kai',id:1}
const admin={name:'Kim',id:3,verwaltung:true}
const basis={teams:[],projekte:[],aufgaben:[],fragen:[],nachrichten:[],dokumente:[],feedback:[],konten:mitglieder}
const eintrag={id:randomUUID(),titel:'Eine Frage',person:'Lea'}
const faelle={
  aufgaben:{...eintrag,nummer:1,erstelltVon:'Lea',inhalt:'Aufgabe',status:'offen',fertig:false,prioritaet:'normal',projekt:''},
  fragen:{...eintrag,zeit:1,grund:'Frage',projekt:'',entwurf:'',verlauf:[]},
  dokumente:{id:randomUUID(),fassungen:[{...eintrag,zeit:1,inhalt:'Artikel'}]},
  feedback:{...eintrag,zeit:1,inhalt:'Feedback',art:'fehler',erledigt:false}
}

test('Zitate verweisen nur auf frühere Beiträge derselben Diskussion und bleiben bei Korrekturen erhalten',()=>{
  const erster={person:'Kim',zeit:2,inhalt:'Eine Idee',anzahl:0,zustimmung:[]}
  const alt={...faelle.fragen,beitraege:[erster]}
  const neu={...erster,zeit:3,inhalt:'Gute Idee!',person:'Kai',antwortAuf:1}
  const mit=beitrag=>({...alt,beitraege:[erster,beitrag]})
  const lokal=(vorher,nachher)=>lokaleKommentareGueltig({fragen:[vorher]},{fragen:[nachher]},ich.name)
  assert.deepEqual(validieren('fragen',mit(neu),alt,basis,ich),mit(neu))
  assert.ok(lokal(alt,mit(neu)))
  for (const antwortAuf of [0,-1,1.5,'1',null,2,3]) {
    const falsch=mit({...neu,antwortAuf})
    assert.throws(()=>validieren('fragen',falsch,alt,basis,ich))
    assert.equal(lokal(alt,falsch),false)
  }
  const ohne={...neu,inhalt:'Geändert',bearbeitet:true}
  delete ohne.antwortAuf
  assert.throws(()=>validieren('fragen',mit(ohne),mit(neu),basis,ich),{status:403})
  assert.equal(lokal(mit(neu),mit(ohne)),false)
})

for (const [bereich,objekt] of Object.entries(faelle)) {
  const feld=bereich==='fragen'?'beitraege':'kommentare'
  const beitrag={person:'Kai',zeit:2,inhalt:'**Hallo** @Lea! ![Bild](bild:0123456789abcdef)'}
  if (bereich==='fragen') Object.assign(beitrag,{anzahl:0,zustimmung:['Lea']})
  const alt={...objekt,[feld]:[beitrag]}
  const stand=e=>({...basis,[bereich]:[e]})
  const korrektur=(inhalt,werte)=>({...objekt,[feld]:[{...beitrag,bearbeitet:true,inhalt,...werte}]})
  const neu=korrektur(beitrag.inhalt+' Noch ein Hinweis.')
  test(bereich+' · Nur eigene Kommentare dürfen nachträglich korrigiert werden',()=>{
    assert.deepEqual(validieren(bereich,neu,alt,basis,ich),neu)
    assert.equal(lokaleKommentareGueltig(stand(alt),stand(neu),ich.name),true)
    assert.throws(()=>validieren(bereich,neu,alt,basis,admin),{status:403})
    assert.equal(lokaleKommentareGueltig(stand(alt),stand(neu),admin.name),false)
    for (const weg of [korrektur('   '),korrektur('Neu',{person:'Kim'}),korrektur('Neu',{zeit:3}),{...objekt,[feld]:[]}]) {
      assert.throws(()=>validieren(bereich,weg,alt,basis,ich),{status:403})
      assert.equal(lokaleKommentareGueltig(stand(alt),stand(weg),ich.name),false)
    }
    assert.throws(()=>validieren(bereich,alt,neu,basis,ich),{status:403})
    if (bereich==='fragen') {
      assert.throws(()=>validieren(bereich,korrektur('Neu',{zustimmung:[]}),alt,basis,ich),{status:403})
      assert.throws(()=>validieren(bereich,{...neu,zeit:3},alt,basis,ich),{status:403})
      const verlauf=[{person:'Lea',zeit:3,abgeschlossen:true}]
      assert.throws(()=>validieren(bereich,{...neu,verlauf},{...alt,verlauf},basis,ich),{status:403})
    }
  })
  test(bereich+' · Eine Korrektur benachrichtigt nur neu erwähnte Personen',()=>{
    const hinweise=e=>benachrichtigungen(stand(alt),stand(e),ich,mitglieder)
    assert.deepEqual(hinweise(neu),[])
    const nachricht=hinweise(korrektur('[@Lea](/os/mitglieder/2) und @Kim, [@Kim](/os/mitglieder/3)'))
    assert.equal(nachricht.length,1)
    assert.equal(nachricht[0].konto,3)
    assert.equal(nachricht[0].art,'erwaehnung')
    assert.match(nachricht[0].ziel,/\?kommentar=1$/)
  })
}

test('Nur die eigene offene Diskussion darf mit Kennzeichnung korrigiert werden',()=>{
  const alt={...faelle.fragen,person:'Kai',grund:'Hallo @Lea',zustimmung:['Lea'],beitraege:[
    {person:'Kim',zeit:2,inhalt:'Antwort',anzahl:0,zustimmung:[]}]}
  const neu={...alt,titel:'Korrektur',grund:'Hallo @Lea und @Kim',bearbeitet:true}
  const stand=f=>({...basis,fragen:[f]})
  const pruefen=(vorher,nachher,wer,erlaubt)=>{
    const speichern=()=>validieren('fragen',nachher,vorher,{...basis,projekte:[{id:nachher.projekt}]},wer)
    if (erlaubt) assert.deepEqual(speichern(),nachher)
    else assert.throws(speichern,{status:403})
    assert.equal(lokaleKommentareGueltig(stand(vorher),stand(nachher),wer.name),erlaubt)
  }
  pruefen(alt,neu,ich,true)
  pruefen(neu,{...neu,titel:'Zweite Korrektur'},ich,true)
  pruefen(alt,neu,admin,false)
  pruefen(alt,{...alt,grund:'Ohne Kennzeichnung'},ich,false)
  pruefen(alt,{...alt,bearbeitet:true},ich,false)
  for (const extra of [{person:'Lea'},{zeit:5},{zustimmung:[]},{beitraege:[]},{projekt:randomUUID()}]) {
    pruefen(alt,{...neu,...extra},ich,false)
  }
  for (const ende of [{abgeschlossen:true},{ergebnis:'Beschlossen',grund:'Grund'}]) {
    const verlauf=[{person:'Kai',zeit:3,...ende}]
    pruefen({...alt,verlauf},{...neu,verlauf},ich,false)
    pruefen(alt,{...neu,verlauf},ich,false)
  }
  const meldungen=benachrichtigungen(stand(alt),stand(neu),ich,mitglieder)
  assert.deepEqual(meldungen.map(h=>[h.konto,h.art,h.ziel]),[[3,'erwaehnung','frage/'+alt.id]])
  const kontext={ich:ich.name,profil:ich,daten:stand(neu)}
  for (const lesen of [zeile,ausfuehrlich]) {
    assert.equal(lesen(kontext,'https://example.org','diskussionen',alt).bearbeitet,undefined)
    assert.equal(lesen(kontext,'https://example.org','diskussionen',neu).bearbeitet,true)
  }
})

test('Abonnierte Diskussionen melden jede neue Antwort einmal, Korrekturen bleiben still',()=>{
  const mitAbos=mitglieder.map(k=>({...k,abos:[eintrag.id]}))
  const stand=beitraege=>({...basis,fragen:[{...faelle.fragen,beitraege}]})
  const antwort={person:'Kai',inhalt:'Hallo',zeit:2,anzahl:0,zustimmung:[]}
  const hinweise=benachrichtigungen(stand([]),stand([antwort]),ich,mitAbos)
  assert.deepEqual(hinweise.map(h=>[h.konto,h.art]),[[2,'antwort'],[3,'antwort']])
  assert.deepEqual(benachrichtigungen(stand([antwort]),stand([{...antwort,inhalt:'Hallo!',bearbeitet:true}]),ich,mitAbos),[])
})

for (const [bereich,objekt] of Object.entries(faelle)) {
  const feld=bereich==='fragen'?'beitraege':'kommentare'
  const mitStimmen=bereich==='fragen'?{anzahl:0,zustimmung:['Lea'],ablehnung:['Kim']}:{}
  const eigener={person:'Kai',zeit:2,inhalt:'Hallo @Lea',bearbeitet:true,...mitStimmen}
  const antwort={person:'Lea',zeit:3,inhalt:'Hallo Kai',...bereich==='fragen'?{anzahl:0,zustimmung:[],antwortAuf:1}:{}}
  const alt={...objekt,[feld]:[eigener,antwort]}
  const mit=liste=>({...alt,[feld]:liste})
  const leer=loeschungen.leeren(eigener)
  const stand=e=>({...basis,[bereich]:[e]})
  const pruefen=(vorher,nachher,wer,erlaubt)=>{
    const speichern=()=>validieren(bereich,structuredClone(nachher),vorher,basis,wer)
    if (erlaubt) assert.deepEqual(speichern(),nachher)
    else assert.throws(speichern,{status:403})
    assert.equal(lokaleKommentareGueltig(stand(vorher),stand(nachher),wer.name,!!wer.verwaltung),erlaubt)
  }
  test(bereich+' · Eigene Kommentare löscht jedes Mitglied, fremde nur die Verwaltung',()=>{
    const neu=mit([leer,antwort])
    pruefen(alt,neu,ich,true)
    pruefen(alt,neu,admin,true)
    pruefen(alt,neu,{name:'Lea',id:2},false)
    pruefen(alt,mit([eigener,loeschungen.leeren(antwort)]),ich,false)
    pruefen(alt,mit([leer,loeschungen.leeren(antwort)]),admin,true)
    // KI-Apps mit Webfreigabe erhalten kein Recht zum Löschen.
    assert.throws(()=>validieren(bereich,structuredClone(neu),alt,basis,{...admin,freigabe:'App'}),{status:403})
    // Die Position bleibt vergeben. Weder Reste noch fremde Angaben sind möglich.
    pruefen(alt,mit([antwort]),admin,false)
    for (const extra of [{person:'Kim'},{zeit:9},{bearbeitet:true},{inhalt:'Von Kim entfernt'}]) {
      pruefen(alt,mit([{...leer,...extra},antwort]),admin,false)
    }
    // Danach lässt sich der Kommentar weder wiederherstellen noch bearbeiten oder bewerten.
    pruefen(neu,alt,ich,false)
    pruefen(neu,mit([{...leer,inhalt:'Doch wieder da',bearbeitet:true},antwort]),ich,false)
    pruefen(neu,mit([leer,antwort,leer]),ich,false)
    if (bereich==='fragen') pruefen(neu,mit([{...leer,zustimmung:['Kai']},antwort]),ich,false)
    assert.deepEqual(benachrichtigungen(stand(alt),stand(neu),ich,mitglieder),[])
  })
}

test('Nach dem Abschluss einer Diskussion löscht nur noch die Verwaltung',()=>{
  const beitrag={person:'Kai',zeit:2,inhalt:'Mein Beitrag',anzahl:0,zustimmung:['Lea']}
  for (const ende of [{abgeschlossen:true},{ergebnis:'Beschlossen',grund:'Grund'}]) {
    const alt={...faelle.fragen,beitraege:[beitrag],verlauf:[{person:'Kim',zeit:3,...ende}]}
    const neu={...alt,beitraege:[loeschungen.leeren(beitrag)]}
    const stand=f=>({...basis,fragen:[f]})
    assert.throws(()=>validieren('fragen',structuredClone(neu),alt,basis,ich),{status:403})
    assert.deepEqual(validieren('fragen',structuredClone(neu),alt,basis,admin),neu)
    assert.equal(lokaleKommentareGueltig(stand(alt),stand(neu),ich.name),false)
    assert.equal(lokaleKommentareGueltig(stand(alt),stand(neu),admin.name,true),true)
    // Alles andere bleibt auch für die Verwaltung unverändert.
    for (const extra of [{zeit:9},{zustimmung:['Kim']},{beitraege:[...neu.beitraege,{...beitrag,person:'Kim',zustimmung:[]}]}]) {
      assert.throws(()=>validieren('fragen',structuredClone({...neu,...extra}),alt,basis,admin),{status:403})
    }
  }
})

test('Gelöschte Kommentare zählen für KI-Apps nicht mit und sind nicht auffindbar',()=>{
  const beitrag={person:'Kai',zeit:2,inhalt:'Geheimnis',anzahl:0,zustimmung:[]}
  const f={...faelle.fragen,beitraege:[loeschungen.leeren(beitrag),{...beitrag,inhalt:'Sichtbar'}]}
  const kontext={ich:ich.name,profil:ich,daten:{...basis,fragen:[f]}}
  assert.equal(zeile(kontext,'https://example.org','diskussionen',f).beitraege,1)
  const {beitraege}=ausfuehrlich(kontext,'https://example.org','diskussionen',f)
  assert.deepEqual(beitraege.eintraege[0],{nummer:1,geloescht:true})
  assert.equal(beitraege.eintraege[1].nummer,2)
  assert.deepEqual(durchsuchen(kontext,'https://example.org','gelöscht'),[])
})
