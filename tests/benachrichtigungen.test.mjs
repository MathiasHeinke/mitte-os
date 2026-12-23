import test from 'node:test'
import assert from 'node:assert/strict'
import { benachrichtigungen, betreff } from '../apps/api/benachrichtigungen.mjs'
import { benachrichtigungsmail, codemail } from '../apps/api/kontomails.mjs'
import { einladung } from '../apps/api/einladung.mjs'
import { sesVersand } from '../apps/api/versand.mjs'

const alle=['Ada','Max','Max Muster','Lisa'].map((name,i)=>({name,konto:i+1}))
const ich={name:'Ada',id:1,verwaltung:true}
const vorher={aufgaben:[],fragen:[],nachrichten:[],projekte:[{id:'p',team:'t',person:'Ada'}],teams:[{id:'t',mitglieder:['Ada','Max']}]}
const arten=(jetzt,alt=vorher)=>benachrichtigungen(alt,{...alt,...jetzt},ich,alle).map(h=>[h.konto,h.art])

test('Zuweisung und Erwähnung im selben Projekt ergeben genau eine E-Mail je Person',()=>{
  const a={id:'a',person:'Max',projekt:'p',kommentare:[],inhalt:'@Max und @Max Muster, mit @Ada und ada@example.org'}
  assert.deepEqual(arten({aufgaben:[a]}),[[2,'zuweisung'],[3,'erwaehnung']])
  const alt={...vorher,aufgaben:[a]}
  assert.deepEqual(arten({aufgaben:[{...a,status:'fertig'}]},alt),[[2,'aufgabe']])
  assert.deepEqual(arten({aufgaben:[a]},alt),[])
  assert.deepEqual(arten({projekte:[{...vorher.projekte[0],phase:1}]}),[[2,'projekt']])
})
test('Artikelkommentare erreichen Erstautor, letzte Bearbeitung und bisherige Beteiligte je einmal',()=>{
  const artikel={id:'d',fassungen:[{person:'Max'},{person:'Lisa'}],kommentare:[{person:'Max'},{person:'Max Muster'}]}
  const alt={...vorher,dokumente:[artikel]}
  const neu={...artikel,kommentare:[...artikel.kommentare,{person:'Ada',inhalt:'Danke @Max und @Ada'}]}
  assert.deepEqual(arten({dokumente:[neu]},alt),[[2,'erwaehnung'],[4,'artikel'],[3,'artikel']])
  assert.deepEqual(arten({dokumente:[artikel]},alt),[])
})

test('Diskussionen erreichen das Projekt, Antworten die Beteiligten und Entscheidungen alle anderen Mitglieder',()=>{
  const f={id:'f',person:'Ada',projekt:'p',beitraege:[],verlauf:[]}
  assert.deepEqual(arten({fragen:[f]}),[[2,'diskussion']])
  const alt={...vorher,fragen:[{...f,person:'Lisa'}]}
  const b={person:'Ada',inhalt:'Hallo @Max Muster.'}
  assert.deepEqual(arten({fragen:[{...f,person:'Lisa',beitraege:[b]}]},alt),[[4,'antwort'],[3,'erwaehnung']])
  const entschieden=arten({fragen:[{...f,verlauf:[{ergebnis:'Ja'}]}]},alt)
  assert.deepEqual(entschieden.sort(([a],[b])=>a-b),[[2,'entscheidung'],[3,'entscheidung'],[4,'entscheidung']])
})
test('Verweise zählen nach Kontonummer, Seitenverweise lösen nichts aus',()=>{
  const erwaehnt=inhalt=>arten({aufgaben:[{id:'a',person:'',kommentare:[],inhalt}]})
  // Der Linktext kann einen früheren Namen enthalten. Er darf auch keine zweite Person treffen.
  assert.deepEqual(erwaehnt('[@Lisa](/os/mitglieder/3) und [@Max](/os/mitglieder/2)'),[[3,'erwaehnung'],[2,'erwaehnung']])
  assert.deepEqual(erwaehnt('[@Max](/os/mitglieder/2), @Max und nochmal [@Max](/os/mitglieder/2)'),[[2,'erwaehnung']])
  assert.deepEqual(erwaehnt('[@Max \\[neu\\]](/os/mitglieder/2)'),[[2,'erwaehnung']])
  for (const seite of ['wissen/d','projekt/p','aufgabe/x','teams/t']) assert.deepEqual(erwaehnt(`[@Lisa](/os/${seite})`),[])
  assert.deepEqual(erwaehnt('[@Ada](/os/mitglieder/1) [@Lisa](/os/mitglieder/99)'),[])
  const alt={...vorher,aufgaben:[{id:'a',person:'',kommentare:[],inhalt:'@Lisa'}]}
  assert.deepEqual(arten({aufgaben:[{...alt.aufgaben[0],inhalt:'[@Lisa](/os/mitglieder/4)'}]},alt),[])
})
test('Nur echte Erwähnungen zählen, auch bei formatiertem Text',()=>{
  const hinweise=inhalt=>arten({aufgaben:[{id:'a',person:'',titel:'Anleitung',kommentare:[],inhalt}]})
  const link='[@Lisa](/os/mitglieder/4)'
  for (const inhalt of ['`'+link+'`','`@Lisa`','~~~\n'+link+'\n~~~','Beispiel\n\n    @Lisa',
    '[Handbuch](https://example.org/@Lisa)','[@Lisa](/os/wissen/d)','lisa@example.org']) {
    assert.deepEqual(hinweise(inhalt),[],inhalt)
  }
  assert.deepEqual(hinweise('**@Max** und `@Lisa`'),[[2,'erwaehnung']])
  assert.deepEqual(hinweise('**'+link+'** und @Lisa'),[[4,'erwaehnung']])
})
test('Private Erwähnungen gehen nur an die Zielperson, Lesebestätigungen lösen nichts aus',()=>{
  const m={von:'Ada',an:'Max',inhalt:'@Lisa'}
  assert.deepEqual(arten({nachrichten:[{...m,inhalt:'[@Lisa](/os/mitglieder/4)'}]}),[[2,'direkt']])
  assert.deepEqual(arten({nachrichten:[m,m]}),[[2,'direkt'],[2,'direkt']])
  assert.deepEqual(arten({nachrichten:[{...m,gelesen:['Max']}]},{...vorher,nachrichten:[m]}),[])
})
test('Jede Benachrichtigung enthält in beiden Fassungen genau das bisherige Ziel',()=>{
  const ursprung='https://mitte.de'
  for (const [art,titel] of Object.entries(betreff)) {
    const pfad=art==='direkt'?'nachrichten':'wissen/abc/kommentare'
    const ziel=ursprung+'/os/'+pfad
    const brief=benachrichtigungsmail(ursprung,art,pfad)
    assert.equal(brief.titel,titel)
    assert.equal(brief.text,titel+'.\n\nIn MITTE öffnen\n'+ziel)
    assert.deepEqual([...brief.html.matchAll(/href="([^"]+)"/g)].map(t=>t[1]),[ziel])
    assert.match(brief.html,/Mitdenken\. Mitreden\. Mitgestalten\./)
    assert.doesNotMatch(brief.html,/mitte-os\.png|undefined/)
  }
})

test('Beide Kontomails zeigen den gleichen kopierbaren Code in HTML und Text',()=>{
  for (const zweck of ['registrieren','passwort']) {
    const {titel,text,html}=codemail('https://mitte.de',zweck,'234567')
    assert.doesNotMatch(titel+html.split('<table')[0],/234567/)
    assert.doesNotMatch(html,/href=|mitte-os\.png/)
    for (const fassung of [html,text]) {
      assert.deepEqual(fassung.match(/234567/g),['234567'])
      assert.match(fassung,/zehn Minuten/)
      assert.match(fassung,zweck==='registrieren'?/Registrierung/:/Passwort zurücksetzen/)
    }
  }
})

test('Namen und Linkziele bleiben in der gemeinsamen Vorlage reiner Text',()=>{
  const ursprung='https://mitte.de'
  const {html}=einladung(ursprung,'Max & <Eva>')
  assert.match(html,/Max &amp; &lt;Eva&gt; lädt dich ein/)
  assert.doesNotMatch(html,/<Eva>/)
  const mail=benachrichtigungsmail(ursprung,'antwort','frage/a" title="b&c')
  assert.ok(mail.html.includes('href="https://mitte.de/os/frage/a&quot; title=&quot;b&amp;c"'))
})

test('SES lässt nur freigegebene Einzeladressen zu und verwendet Frankfurt',async()=>{
  const auftraege=[]
  assert.throws(()=>sesVersand({}))
  const v=sesVersand({MITTE_SES_ID:'test',MITTE_SES_SCHLUESSEL:'test',MITTE_SES_TESTADRESSEN:'Ada@example.org'},optionen=>{
    assert.equal(optionen.region,'eu-central-1')
    return {send:async befehl=>auftraege.push(befehl.input)}
  })
  await assert.rejects(v.senden('max@example.org','Test','Test'))
  await v.senden('ada@example.org','Test','Inhalt')
  assert.deepEqual(auftraege[0].Destination,{ToAddresses:['ada@example.org']})
  assert.equal(auftraege.length,1)
  await v.senden('ada@example.org','Einladung','Textfassung','<p>Einladung</p>')
  assert.equal(auftraege[1].Content.Simple.Body.Html.Data,'<p>Einladung</p>')
  assert.equal(auftraege[1].Content.Simple.Body.Text.Data,'Textfassung')
})

test('SES wechselt nur bei aktiver Freigabe und beiden Sperrlisten in den Produktivversand',async()=>{
  const konto={ProductionAccessEnabled:false,SendingEnabled:true,SuppressionAttributes:{SuppressedReasons:['BOUNCE']}}
  const post=[]
  const v=sesVersand({MITTE_SES_ID:'test',MITTE_SES_SCHLUESSEL:'test',MITTE_SES_TESTADRESSEN:'ada@example.org',
    MITTE_SES_MODUS:'automatisch'},()=>({send:async cmd=>cmd.input.Content?post.push(cmd.input):konto}))
  const mail='kai@example.org'
  await v.pruefen()
  await assert.rejects(v.senden(mail,'Hallo','Text'))
  konto.ProductionAccessEnabled=true
  await v.pruefen()
  assert.equal(v.erlaubt(mail),false)
  konto.SuppressionAttributes.SuppressedReasons.push('COMPLAINT')
  await v.pruefen()
  await v.senden(mail,'Hallo','Text')
  assert.equal(post[0].Content.Simple.Subject.Data,'Hallo')
  assert.equal(v.erlaubt('kai@example.org,ada@example.org'),false)
  konto.SendingEnabled=false
  await v.pruefen()
  assert.equal(v.erlaubt(mail),false)
})
