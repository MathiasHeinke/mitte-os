import test from 'node:test'
import assert from 'node:assert/strict'
import { auswahl, ereignisse, sammelmail, sammeln } from '../apps/api/sammelmail.mjs'

const namen=new Map([[1,'Kim'],[2,'Kai'],[3,'Ida <b>']])
const alle=liste=>liste.reduce((bisher,e)=>sammeln(bisher,e),null)
const antwort=(nr,autor=1,text='Text '+nr,thema='frage/f')=>({art:'antwort',ziel:thema+'?kommentar='+nr,
  kontext:{autor,typ:'antwort',objekt:'Diskussion',titel:'Was testen wir?',text}})
const aufgabe=(wechsel,autor=1)=>({art:'aufgabe',ziel:'aufgabe/a',
  kontext:{autor,typ:'aufgabe',objekt:'Aufgabe MIT-07',titel:'Links prüfen',wechsel}})
const brief=(sammlung,persoenlich,erlaubt=()=>true)=>sammelmail('https://mitte.de',auswahl(sammlung,namen,erlaubt,persoenlich))

test('Mehrere Antworten zeigen Anzahl, Namen, den letzten Auszug und den Weg zur ersten neuen Antwort',()=>{
  const sammlung=alle([antwort(4),antwort(5,2),antwort(6,3,'Zuletzt <script>')])
  assert.equal(ereignisse(sammlung),3)
  const {titel,text,html}=brief(sammlung)
  assert.equal(titel,'3 neue Antworten · Was testen wir?')
  assert.match(text,/von Kim, Kai und Ida <b>/)
  assert.match(text,/schreibt „Zuletzt <script>“/)
  assert.match(text,/frage\/f\?kommentar=4/)
  assert.doesNotMatch(html,/<script>|Ida <b>|undefined/)
})

test('Änderungen an einer Aufgabe werden zusammengezogen, zurückgenommene entfallen',()=>{
  const {titel,text}=brief(alle([
    aufgabe([['Status','Offen','In Arbeit'],['Priorität','Normal','Hoch']]),
    aufgabe([['Status','In Arbeit','Erledigt'],['Beschreibung aktualisiert']],2),
    aufgabe([['Priorität','Hoch','Normal'],['Beschreibung aktualisiert']]),
    {art:'aufgabe',ziel:'aufgabe/a?kommentar=1',kontext:{autor:2,typ:'kommentar',objekt:'Aufgabe MIT-07',titel:'Links prüfen',text:'Fertig'}}
  ]))
  assert.equal(titel,'1 neuer Kommentar und 3 Änderungen · MIT-07 Links prüfen')
  assert.match(text,/Status · Offen → Erledigt/)
  assert.equal(text.match(/Beschreibung aktualisiert/g).length,1)
  assert.doesNotMatch(text,/Priorität|In Arbeit/)
  assert.match(text,/aufgabe\/a\?kommentar=1/)
})

test('Gelesenes, Abbestelltes und gesperrte Konten erscheinen nicht',()=>{
  const sammlung=alle([antwort(4),antwort(5),antwort(1,9,'Gesperrt','frage/g'),aufgabe([['Status','Offen','Erledigt']])])
  assert.deepEqual(auswahl(sammlung,namen,()=>true,{gelesen:{f:4}}).themen.map(t=>t.thema),['frage/f','aufgabe/a'])
  assert.deepEqual(auswahl(sammlung,namen,()=>true,{gelesen:{f:5}}).themen.map(t=>t.thema),['aufgabe/a'])
  assert.deepEqual(auswahl(sammlung,namen,()=>true,{stumm:['f']}).themen.map(t=>t.thema),['aufgabe/a'])
  assert.deepEqual(auswahl(sammlung,namen,art=>art!=='aufgabe').themen.map(t=>t.thema),['frage/f'])
  const {titel,text}=brief(sammlung)
  assert.equal(titel,'Neues zu 2 Themen')
  assert.doesNotMatch(text,/Gesperrt/)
})

test('Sehr viele Themen und lange Beiträge bleiben begrenzt',()=>{
  const sammlung=alle(Array.from({length:23},(_,i)=>antwort(1,1,'🍏'.repeat(500),'frage/'+i)))
  assert.equal(sammlung.themen.length,20)
  assert.equal(ereignisse(sammlung),23)
  assert.ok(sammlung.themen.every(t=>Array.from(t.auszug.text).length<=200 && t.auszug.text.isWellFormed()))
  assert.match(brief(sammlung).text,/3 weitere Neuigkeiten findest du/)
})
