import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import kanalplan from '../apps/web/kanalplan.js'
import {lokaleNachrichten} from '../apps/api/nachrichten.mjs'
import {lokaleTermine} from '../apps/api/termine.mjs'
import regeln from '../apps/web/lesestand.js'
import {eigeneNachrichten} from '../apps/mcp/darstellung.mjs'

const p={id:'p'}
const fragen=[
  {id:'a',projekt:'p',abschnitt:'Quelle',unterchats:[{id:1,name:'Bild'},{id:2,name:'Name'}]},
  {id:'b',projekt:'p',abschnitt:'Ziel',unterchats:[{id:1,name:'Übersicht'}]},
  {id:'c',projekt:'anderes',abschnitt:'Fremd'}
]
test('Die Reihenfolge übersteht eine Umbenennung. Ein verschobener Zweig behält seinen Ursprung.',()=>{
  const plan=kanalplan.lesen(p,fragen)
  plan.push({id:'neu',name:'Neu',threads:[]})
  plan[0].name='Einstieg'
  assert.ok(kanalplan.verschieben(plan,'thread','b','neu'))
  assert.ok(kanalplan.verschieben(plan,'chat','a:2','b','b:1'))
  assert.deepEqual(kanalplan.ort(plan,'a',2).t.chats,['a:2','b:1'])
  assert.equal(kanalplan.ort(plan,'a',2).a.id,'neu')
  assert.equal(kanalplan.ort(plan,'a').a.name,'Einstieg')
  assert.deepEqual(kanalplan.lesen({...p,kanalplan:plan},fragen),plan)
  assert.ok(kanalplan.gueltig(null,{projekte:[{...p,kanalplan:plan}],fragen}))
  assert.equal(kanalplan.verschieben(plan,'chat','a:1','c'),false)
  assert.equal(kanalplan.verschieben(plan,'thread','a','fremd'),false)
})
test('Fremde Threads, doppelte Ziele und ungültige Abschnitte werden abgelehnt',()=>{
  for (const aendern of [
    a=>a[0].threads.push({id:'c',chats:[]}),
    a=>a[1].threads[0].chats.push('a:1'),
    a=>a[1].threads[0].chats.push('c:1'),
    a=>a[1].name='quelle',a=>a[1].name='',a=>a[1].name=' Leer',a=>a[0].id=a[1].id
  ]) {
    const plan=kanalplan.lesen(p,fragen)
    aendern(plan)
    assert.equal(kanalplan.gueltig(null,{projekte:[{...p,kanalplan:plan}],fragen}),false)
  }
})
const konten=['Kim','Alex','Jona'].map((name,i)=>({name,konto:i+1,status:'aktiv'}))
const teams=[{id:'produktion',mitglieder:['Kim','Alex'],name:'Produktion'}]
const direkt={id:randomUUID(),an:'Kim',von:'Alex',zeit:1,inhalt:'Privat',gelesen:[]}
const team={...direkt,id:randomUUID(),team:'produktion',inhalt:'Für das Team'}
test('Identische Personen teilen weder private Nachrichten noch Lesestand mit dem Teamraum',()=>{
  const nachrichten=[direkt,team]
  assert.deepEqual(lokaleNachrichten([],nachrichten,'Alex',konten,teams),nachrichten)
  assert.equal(lokaleNachrichten([],[{...team,an:'Jona'}],'Alex',konten,teams),null)
  assert.equal(lokaleNachrichten([],[{...team,von:'Jona'}],'Jona',konten,teams),null)
  const liste=regeln.gespraeche({name:'Kim'},nachrichten,['Alex','Kim','Jona'],'',teams)
  assert.deepEqual(liste.find(g=>g.team).verlauf,[team])
  assert.deepEqual(liste.find(g=>g.name==='Alex').verlauf,[direkt])
  assert.deepEqual(regeln.lesestand({id:1},liste,'nachrichten/team-produktion').post.map(n=>n.id),[direkt.id])
  assert.deepEqual(eigeneNachrichten({daten:{nachrichten},ich:'Kim'}),[direkt])
})
test('Teamtermin: nur ausgewählte Teammitglieder sehen die Einladung',()=>{
  const db=new DatabaseSync(':memory:')
  try {
    const t=lokaleTermine(db)
    const eingabe={team:'produktion',titel:'Runde',fest:true,zeiten:[Math.ceil(Date.now()/60000)*60000+600000],dauer:30,
      ort:{art:'link',wert:'https://video.example.invalid/probe'},gaeste:[2]}
    const speichern=(g,wer=0)=>t.schreiben(null,g,{id:wer+1,name:konten[wer].name},{teams},konten)
    assert.throws(()=>speichern({...eingabe,gaeste:[3]}),{status:403})
    assert.throws(()=>speichern(eingabe,2),{status:403})
    const termin=speichern(eingabe)
    assert.equal(t.holen(termin.id,2).team,'produktion')
    assert.throws(()=>t.schreiben(termin.id,{aktion:'festlegen',zeit:termin.zeit,ort:termin.ort,version:termin.version,gaeste:[3]},
      {id:1,name:'Kim'},{teams},konten),{status:403})
    assert.throws(()=>t.holen(termin.id,3),{status:404})
    assert.deepEqual(t.liste(3),[])
  } finally {db.close()}
})
