import test from 'node:test'
import assert from 'node:assert/strict'
import { benachrichtigungen } from '../apps/api/benachrichtigungen.mjs'
import { auszug } from '../apps/api/mailinhalt.mjs'
import { hinweismail } from '../apps/api/hinweismail.mjs'
import { sesVersand } from '../apps/api/versand.mjs'

const basis='https://mitte.de'
const ich={id:1,name:'Kim',verwaltung:true}
const alle=['Kim','Kai','Ida','Lea','Jan'].map((name,i)=>({name,konto:i+1}))
const projekt={id:'p',titel:'MITTE & OS',person:'Jan',team:'t',phase:4}
const aufgabe={id:'a',nummer:7,titel:'Links prüfen',status:'offen',prioritaet:'normal',person:'Kai',
  projekt:'p',erstelltVon:'Lea',kommentare:[],inhalt:'Einstieg'}
const stand={nachrichten:[],fragen:[],projekte:[projekt],teams:[{id:'t',name:'Produkt',mitglieder:['Ida','Kai','Jan']}],
  aufgaben:[aufgabe],dokumente:[],feedback:[]}
const ereignisse=aenderung=>benachrichtigungen(stand,{...stand,...aenderung},ich,alle)
function mail(h) {
  return hinweismail(basis,{...h,zeit:new Date(0),empfaenger:alle[h.konto-1].name},{...h.kontext,name:ich.name})
}

test('Derselbe Kommentar zeigt für alle Beteiligten denselben Text und die passende Aktion',()=>{
  const kommentar={person:ich.name,inhalt:'**Bitte** prüfen, @Kai. <script>Test</script> & mehr.'}
  const hinweise=ereignisse({aufgaben:[{...aufgabe,kommentare:[kommentar]}]})
  assert.equal(hinweise.length,4)
  assert.deepEqual(hinweise.map(h=>h.art).sort(),['antwort','erwaehnung','projekt','projekt'])
  for (const h of hinweise) {
    const {html,titel,text}=mail(h)
    assert.match(html,/href="https:\/\/mitte.de\/os\/projekt\/p"/)
    assert.match(html,/href="https:\/\/mitte.de\/os\/aufgabe\/a\?kommentar=1"/)
    assert.match(html,/MITTE &amp; OS/)
    assert.match(html,/&lt;script&gt;/)
    assert.doesNotMatch(html,/<script>|\*\*|undefined/)
    assert.match(text,/Bitte prüfen, @Kai/)
    assert.match(titel,/Links prüfen/)
    if (h.konto===2) {
      assert.match(html,/>@Kai<\/strong>/)
      assert.match(html,/Zur Erwähnung/)
    } else assert.match(html,/Zum Kommentar/)
  }
})

test('Status, Priorität und Projektleitung zeigen den bisherigen und neuen Wert',()=>{
  const [a]=ereignisse({aufgaben:[{...aufgabe,status:'arbeit',prioritaet:'hoch'}]})
  const brief=mail(a)
  assert.match(brief.text,/Status · Offen → In Arbeit/)
  assert.match(brief.text,/Priorität · Normal → Hoch/)
  assert.match(brief.titel,/MIT-07 · In Arbeit/)
  const [p]=ereignisse({projekte:[{...projekt,person:'Ida',phase:0}]})
  assert.match(mail(p).text,/Projektleitung · Jan → Ida/)
  assert.match(mail(p).text,/Status · Geplant → In Arbeit/)
})

test('Eine neue Diskussion, eine Entscheidung und die Begründung sind ohne Projekt verständlich',()=>{
  const frage={id:'f',titel:'Wie starten wir?',grund:'Was testen wir?',person:'Kim',projekt:'',beitraege:[],verlauf:[]}
  const [neu]=ereignisse({fragen:[frage]})
  assert.match(mail(neu).text,/Was testen wir\?/)
  assert.doesNotMatch(mail(neu).html,/\/os\/projekt\//)
  const beschlossen={...frage,verlauf:[{ergebnis:'Erst mobil testen',grund:'Viele nutzen ein Smartphone.'}]}
  const [h]=benachrichtigungen({...stand,fragen:[frage]},{...stand,fragen:[beschlossen]},ich,alle)
  const {text,html}=mail(h)
  assert.match(text,/Erst mobil testen/)
  assert.match(text,/Viele nutzen ein Smartphone/)
  assert.match(html,/\/os\/entscheidung\/f/)
})

test('Vorschauen behalten späte Erwähnungen, entfernen Markdown und verweisen nur auf Anhänge',()=>{
  const inhalt='[Anleitung](https://example.org) **testen** ![Bild](bild:1234567812345678) ![Film](video:1234567812345679) ![Vertraulich.pdf](pdf:1234567812345680)'
  assert.deepEqual(auszug(inhalt),{text:'Anleitung testen',anhang:'1 Bild · 1 Video · 1 PDF'})
  assert.equal(auszug('[@Ida](/os/mitglieder/2) siehe [@Handbuch \\[neu\\]](/os/wissen/d)').text,'@Ida siehe Handbuch [neu]')
  const lang=auszug('🍏'.repeat(910)+' @Ida bitte prüfen '+' Ende'.repeat(200),'Ida')
  assert.ok(Array.from(lang.text).length<=500)
  assert.match(lang.text,/@Ida bitte prüfen/)
  assert.ok(lang.text.isWellFormed())
  assert.equal(auszug('a'.repeat(500)).text.length,500)
})

test('SES bettet nur das kleine Profilbild ein und trennt Antworten von der persönlichen Adresse',async()=>{
  const post=[]
  const v=sesVersand({MITTE_SES_ID:'test',MITTE_SES_SCHLUESSEL:'test',MITTE_SES_TESTADRESSEN:'ida@example.org'},
    ()=>({send:async cmd=>post.push(cmd.input)}))
  const foto=Buffer.from('Beispiel')
  await v.senden('ida@example.org','Beitrag','Text','<img src="cid:profil@mitte.de">',{hinweis:true,foto})
  const [bild]=post[0].Content.Simple.Attachments
  assert.equal(bild.ContentDisposition,'INLINE')
  assert.equal(bild.ContentId,'profil@mitte.de')
  assert.deepEqual(bild.RawContent,foto)
  assert.deepEqual(post[0].ReplyToAddresses,['nicht-antworten@mitte.de'])
  await v.senden('ida@example.org','Einladung','Beispiel')
  assert.equal(post[1].Content.Simple.Attachments,undefined)
  assert.notDeepEqual(post[0].ReplyToAddresses,post[1].ReplyToAddresses)
})

test('Der Wochenbrief ordnet mehrere Profilbilder den richtigen Namen zu',async()=>{
  const post=[]
  const v=sesVersand({MITTE_SES_ID:'test',MITTE_SES_SCHLUESSEL:'test',MITTE_SES_TESTADRESSEN:'ida@example.org'},
    ()=>({send:async cmd=>post.push(cmd.input)}))
  const fotos=[Buffer.from('Kai'),Buffer.from('Kim')]
  await v.senden('ida@example.org','Woche','Text','Vorschau',{hinweis:true,fotos})
  const bilder=post[0].Content.Simple.Attachments
  assert.deepEqual(bilder.map(b=>b.ContentId),['profil-1@mitte.de','profil-2@mitte.de'])
  assert.deepEqual(bilder.map(b=>b.RawContent),fotos)
  assert.ok(bilder.every(b=>b.ContentDisposition==='INLINE'))
  assert.deepEqual(post[0].Destination,{ToAddresses:['ida@example.org']})
})
