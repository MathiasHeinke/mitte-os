import test from 'node:test'
import assert from 'node:assert/strict'
import { arbeitsbereich } from './arbeitsbereich.mjs'

const {lesen,mitLinks,kurz}=arbeitsbereich().ausfuehren('beitraege')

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
