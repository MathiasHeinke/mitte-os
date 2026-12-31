import test from 'node:test'
import assert from 'node:assert/strict'
import { auswahl, sammelmail, sammeln } from '../apps/api/sammelmail.mjs'

const namen=new Map([[1,'Kim'],[2,'Kai'],[3,'Ida <b>']])
const alle=liste=>liste.reduce((bisher,e)=>sammeln(bisher,e),null)
const antwort=(nr,autor=1,text='Text '+nr,thema='frage/f')=>({art:'antwort',ziel:thema+'?kommentar='+nr,
  kontext:{autor,typ:'antwort',objekt:'Diskussion',titel:'Was testen wir?',text}})
const aufgabe=(wechsel,autor=1)=>({art:'aufgabe',ziel:'aufgabe/a',
  kontext:{autor,typ:'aufgabe',objekt:'Aufgabe MIT-07',titel:'Links prüfen',wechsel}})
const brief=(sammlung,persoenlich,erlaubt=()=>true)=>sammelmail('https://mitte.de',auswahl(sammlung,namen,erlaubt,persoenlich),namen)

test('Mehrere Antworten zeigen Anzahl, Namen, den letzten Auszug und den Weg zur ersten neuen Antwort',()=>{
  const sammlung=alle([antwort(4),antwort(5,2),antwort(6,3,'Zuletzt <script>')])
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
  const ziele=(persoenlich,erlaubt=()=>true)=>auswahl(sammlung,namen,erlaubt,persoenlich).ereignisse.map(e=>e.ziel)
  assert.deepEqual(ziele(),['frage/f?kommentar=4','frage/f?kommentar=5','aufgabe/a'])
  assert.deepEqual(ziele({gelesen:{f:4}}),['frage/f?kommentar=5','aufgabe/a'])
  assert.deepEqual(ziele({gelesen:{f:5}}),['aufgabe/a'])
  assert.deepEqual(ziele({stumm:['f']}),['aufgabe/a'])
  assert.deepEqual(ziele({},art=>art!=='aufgabe'),['frage/f?kommentar=4','frage/f?kommentar=5'])
  const {titel,text}=brief(sammlung)
  assert.equal(titel,'Neues zu 2 Themen')
  assert.doesNotMatch(text,/Gesperrt/)
})

test('Bei teilweise gelesenen Diskussionen zählen nur die übrigen Antworten',()=>{
  const abschluss={art:'antwort',ziel:'frage/f',kontext:{autor:3,typ:'geschlossen',objekt:'Diskussion',titel:'Was testen wir?'}}
  const {titel,text}=brief(alle([antwort(4),antwort(5,2),abschluss]),{gelesen:{f:4}})
  assert.equal(titel,'1 neue Antwort und 1 Änderung · Was testen wir?')
  assert.match(text,/von Kai und Ida <b>/)
  assert.match(text,/Kai schreibt „Text 5“/)
  assert.match(text,/frage\/f\?kommentar=5/)
  assert.doesNotMatch(text,/Kim|Text 4|kommentar=4/)
})

test('Sehr viele Themen und lange Beiträge bleiben begrenzt',()=>{
  const themen=anzahl=>alle(Array.from({length:anzahl},(_,i)=>antwort(1,1,'🍏'.repeat(500),'frage/'+i)))
  const {text}=brief(themen(23))
  assert.equal(text.match(/schreibt/g).length,20)
  assert.ok(text.isWellFormed() && text.match(/🍏+…/gu).every(z=>Array.from(z).length<=200))
  assert.match(text,/3 weitere Neuigkeiten findest du/)
  assert.equal(themen(103).ereignisse.length,100)
  assert.match(brief(themen(103)).text,/83 weitere Neuigkeiten findest du/)
})
