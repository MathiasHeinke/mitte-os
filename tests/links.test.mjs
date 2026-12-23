import test from 'node:test'
import assert from 'node:assert/strict'
import { arbeitsbereich } from './arbeitsbereich.mjs'

const {ausfuehren,daten}=arbeitsbereich()
const {lesen,mitLinks,kurz}=ausfuehren('beitraege')
const verweise=ausfuehren('verweise')

test('Markdown-Tabellen behalten ihre Ausrichtung ohne eingebettete Stile',()=>{
  const tabelle=lesen('| A | B | C | D |\n| :-- | :-: | --: | --- |\n| w | x | y | z |')
  assert.doesNotMatch(tabelle,/style=/)
  for (const klasse of ['links','mittig','rechts']) {
    assert.ok(tabelle.includes('<th class="zelle-'+klasse+'">'))
    assert.ok(tabelle.includes('<td class="zelle-'+klasse+'">'))
  }
  assert.ok(tabelle.includes('<td>z</td>'))
})

test('Webadressen mit und ohne Protokoll behalten ihren sichtbaren Text und ihre Satzzeichen',()=>{
  for (const anzeigen of [lesen,mitLinks]) {
    const html=anzeigen('Siehe staging.mitte.de, „www.beispiel.dev“ oder (http://beispiel.de/weg?a=1&b=2#ziel).')
    assert.match(html,/href="https:\/\/staging\.mitte\.de"[^>]*>staging\.mitte\.de<\/a>,/)
    assert.match(html,/href="https:\/\/www\.beispiel\.dev"[^>]*>www\.beispiel\.dev<\/a>“/)
    assert.ok(html.includes('href="http://beispiel.de/weg?a=1&amp;b=2#ziel"'))
    assert.ok(html.includes('</a>).'))
    assert.equal(html.match(/<a /g).length,3)
  }
})

test('Vorhandene Links, E-Mail-Adressen, Code und kurze Vorschauen bleiben intakt',()=>{
  const html=lesen('[mitte.de](https://beispiel.de) und `mitte.de` sowie test@example.org')
  assert.ok(html.includes('<a href="https://beispiel.de">mitte.de</a>'))
  assert.ok(html.includes('<code>mitte.de</code>'))
  assert.ok(html.includes('href="mailto:test@example.org"'))
  assert.equal(html.match(/<a /g).length,2)
  assert.equal(kurz('Siehe **mitte.de**'),'Siehe mitte.de')
})

test('Reine Textfelder behalten Leerzeilen und Formatzeichen. HTML bleibt Text',()=>{
  const inhalt='**Stand**\n\n<em>Text</em> & "Hinweis"\n'
  assert.equal(mitLinks(inhalt),'**Stand**\n\n&lt;em&gt;Text&lt;/em&gt; &amp; &quot;Hinweis&quot;\n')
  for (const anzeigen of [lesen,mitLinks]) {
    assert.doesNotMatch(anzeigen('Version 1.2.3 <b>weiter</b> [Text](javascript:Test)'),/<b>|href=/)
    assert.ok(anzeigen('Mehr auf münchen.de').includes('href="https://xn--mnchen-3ya.de"'))
  }
})

test('Verweise zeigen nach einer Umbenennung den aktuellen Namen und Titel',()=>{
  const projekt=daten.projekte[0]
  const inhalt=`[@Früher](/os/mitglieder/1) zu [@Alter **Titel**](/os/projekt/${projekt.id})`
  assert.match(lesen(inhalt),/<a href="\/os\/mitglieder\/1" class="seitenverweis">@Kim Beispiel<\/a>/)
  assert.equal(kurz(inhalt),'@Kim Beispiel zu '+projekt.titel)
  ausfuehren(`projekte[0].titel='<b>Neu</b>'`)
  assert.match(lesen(inhalt),/&lt;b&gt;Neu&lt;\/b&gt;<\/a>/)
  ausfuehren(`projekte[0].titel=${JSON.stringify(projekt.titel)}`)
})

test('Unbekannte Ziele behalten ihren Text, eigene Links bleiben unverändert',()=>{
  assert.equal(kurz('[@Gelöscht](/os/wissen/fehlt) [@Weg](/os/mitglieder/99)'),'Gelöscht @Weg')
  assert.equal(kurz('[Mein Text](/os/mitglieder/1) [@Name](https://beispiel.de)'),'Mein Text @Name')
  assert.equal(kurz('[@Text](/os/constructor/1)'),'@Text')
})

test('Eine Auswahl ergibt auch mit Sonderzeichen genau einen Link',()=>{
  for (const titel of ['A [b] *c* _d_ `e`','C:\\ <x> & ~y~','](/os/x)']) {
    const inhalt=verweise.alsMarkdown({ziel:'wissen/fehlt',titel})
    assert.equal(kurz(inhalt),titel)
    assert.equal(lesen(inhalt).match(/<a /g).length,1)
  }
})

test('Die Suche öffnet sich nach @, aber nicht in E-Mail-Adressen oder fertigen Verweisen',()=>{
  const suche=(value,stelle=value.length)=>verweise.eingabe({value,selectionStart:stelle,selectionEnd:stelle})?.suche
  assert.equal(suche('@'),'')
  assert.equal(suche('Hallo (@Kim B'),'Kim B')
  assert.equal(suche('Zeile\n@Ki'),'Ki')
  for (const inhalt of ['kim@','kim.b@example.org','a+b@ex','[@Kim','https://x.de/@kim','@ Kim','@Kim\nweiter']) {
    assert.equal(suche(inhalt),undefined,inhalt)
  }
})

test('Treffer nennen zuerst Mitglieder und danach Seiten mit passendem Titel',()=>{
  const projekt=daten.projekte[0]
  const treffer=wert=>verweise.treffer(wert)
  assert.equal(treffer('kim')[0].ziel,'mitglieder/1')
  assert.ok(treffer(projekt.titel).some(t=>t.ziel==='projekt/'+projekt.id && t.gruppe==='Seiten'))
  assert.equal(treffer('gibt es nicht').length,0)
  assert.ok(treffer('').length<=13)
})
