import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { validieren } from '../apps/staging/regeln.mjs'
import { lokaleKommentareGueltig } from '../apps/api/kommentare.mjs'
import { benachrichtigungen } from '../apps/api/benachrichtigungen.mjs'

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

test('Abonnierte Diskussionen melden jede neue Antwort einmal, Korrekturen bleiben still',()=>{
  const mitAbos=mitglieder.map(k=>({...k,abos:[eintrag.id]}))
  const stand=beitraege=>({...basis,fragen:[{...faelle.fragen,beitraege}]})
  const antwort={person:'Kai',inhalt:'Hallo',zeit:2,anzahl:0,zustimmung:[]}
  const hinweise=benachrichtigungen(stand([]),stand([antwort]),ich,mitAbos)
  assert.deepEqual(hinweise.map(h=>[h.konto,h.art]),[[2,'antwort'],[3,'antwort']])
  assert.deepEqual(benachrichtigungen(stand([antwort]),stand([{...antwort,inhalt:'Hallo!',bearbeitet:true}]),ich,mitAbos),[])
})
