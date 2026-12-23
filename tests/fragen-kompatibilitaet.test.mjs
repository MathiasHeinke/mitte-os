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
