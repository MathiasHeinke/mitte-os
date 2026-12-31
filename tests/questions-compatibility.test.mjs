import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { validieren } from '../apps/staging/regeln.mjs'

test('Antworten und Abschließen bewahren vorhandene Stimmen auch mit einer älteren Oberfläche',()=>{
  const profil={name:'Kim'}
  const frage={id:randomUUID(),titel:'Was fehlt?',person:'Kim',grund:'',projekt:'',zeit:1,entwurf:'',verlauf:[],beitraege:[]}
  const antwort={person:'Kim',inhalt:'Ein Beispiel.',zeit:2,anzahl:0,zustimmung:[]}
  for (const zustimmung of [[],['Kai']]) {
    const alt={...frage,zustimmung}
    const neu=validieren('fragen',{...frage,beitraege:[antwort]},alt,{teams:[]},profil)
    assert.deepEqual(neu.zustimmung,zustimmung)
    const zu={...neu,verlauf:[{person:'Kim',zeit:3,abgeschlossen:true}]}
    assert.deepEqual(validieren('fragen',zu,neu,{teams:[]},profil).zustimmung,zustimmung)
    assert.throws(()=>validieren('fragen',{...zu,zustimmung:['Lea']},neu,{teams:[]},profil),{status:403})
  }
})

test('Stimmen dagegen folgen denselben Regeln und bleiben mit einer älteren Oberfläche erhalten',()=>{
  const kim={name:'Kim'}, lea={name:'Lea'}, basis={teams:[]}
  const antwort={person:'Kai',inhalt:'Ein Beispiel.',zeit:2,anzahl:0,zustimmung:['Lea']}
  const frage={id:randomUUID(),titel:'Was fehlt?',person:'Kai',grund:'',projekt:'',zeit:2,entwurf:'',verlauf:[],beitraege:[antwort]}
  const pruefen=(wert,alt,profil)=>validieren('fragen',wert,alt,basis,profil)
  const mit=(f,stimmen,beitrag={})=>({...f,...stimmen,beitraege:[{...f.beitraege[0],...beitrag},...f.beitraege.slice(1)]})
  assert.throws(()=>pruefen({...frage,id:randomUUID(),person:'Kim',beitraege:[],ablehnung:['Kim']},undefined,kim),{status:403})
  assert.throws(()=>pruefen(mit(frage,{ablehnung:['Lea']}),frage,kim),{status:403})
  assert.throws(()=>pruefen(mit(frage,{},{ablehnung:['Kim','Kim']}),frage,kim),{status:403})
  // Niemand stimmt zugleich dafür und dagegen.
  assert.throws(()=>pruefen(mit(frage,{},{ablehnung:['Lea']}),frage,lea),{status:403})
  let stand=pruefen(mit(frage,{ablehnung:['Kim']},{ablehnung:['Kim']}),frage,kim)
  // Der Wechsel der Richtung kommt in einer Speicherung an.
  stand=pruefen(mit(stand,{},{zustimmung:[],ablehnung:['Kim','Lea']}),stand,lea)
  assert.deepEqual(stand.beitraege[0].ablehnung,['Kim','Lea'])
  // Eine ältere Oberfläche antwortet, korrigiert und schließt ab, ohne die Listen zu senden.
  const ohne=f=>{
    const {ablehnung,...rest}=f
    return {...rest,beitraege:f.beitraege.map(({ablehnung,...b})=>b)}
  }
  const neu={person:'Kim',inhalt:'Noch eins.',zeit:3,anzahl:0,zustimmung:[]}
  const like=pruefen(mit(ohne(stand),{zustimmung:['Kim']},{zustimmung:['Kim']}),stand,kim)
  assert.deepEqual(like.ablehnung,[])
  assert.deepEqual(like.beitraege[0].ablehnung,['Lea'])
  stand=pruefen({...ohne(stand),zeit:3,beitraege:[...ohne(stand).beitraege,neu]},stand,kim)
  assert.deepEqual([stand.ablehnung,stand.beitraege[0].ablehnung,stand.beitraege[1].ablehnung],[['Kim'],['Kim','Lea'],undefined])
  assert.throws(()=>pruefen({...stand,zeit:4,beitraege:[...stand.beitraege,{...neu,zeit:4,ablehnung:['Kim']}]},stand,kim),{status:403})
  const zu={...ohne(stand),verlauf:[{person:'Kai',zeit:5,abgeschlossen:true}]}
  stand=pruefen(zu,stand,{name:'Kai'})
  assert.deepEqual(stand.beitraege[0].ablehnung,['Kim','Lea'])
  assert.throws(()=>pruefen(mit(stand,{ablehnung:[]}),stand,kim),{status:403})
})
