import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { original } from '../apps/ki/quellen.mjs'
import { createTwoFilesPatch } from 'diff'

// Dieselbe Anmeldung wie in mcp-browser.mjs; keine persönlichen Sitzungen
// oder öffentlichen Dienste. Der Agent startet, ein Mensch prüft im Browser.
export async function vorschlagImWeb(p,ort,token,breite) {
  const client=new Client({name:'git-test',version:'1'})
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(ort+'/mcp'),{
      requestInit:{headers:{Authorization:'Bearer '+token}}
    }))
    async function rufen(name,werte) {
      const r=await client.callTool({name,arguments:werte})
      assert.ok(!r.isError,r.content[0].text.slice(0,200))
      return JSON.parse(r.content[0].text)
    }
    const {id}=await rufen('aufgabe_erstellen',{titel:'Profilbild im Menü '+breite})
    const {stand}=await rufen('vorschlaege_lesen',{id})
    const alt=original['navigation.js']
    const neu=alt.replace("punkt('konto-profil','person','Mein Profil')",
      "punkt('konto-profil','person','Mein Profil öffnen')")
    const pfad='apps/web/navigation.js'
    const patch=createTwoFilesPatch('a/'+pfad,'b/'+pfad,alt,neu,'','',{context:3})
    const f=await rufen('vorschlag_einreichen',{id,stand,vorgang:randomUUID(),
      titel:'Beschriftung',inhalt:'Das Ziel benennen.',ansicht:'menue',patch})
    await p.goto(f.link)
    const probe=p.frameLocator('.v-bilder iframe')
    await probe.getByText('Mein Profil öffnen',{exact:true}).waitFor({timeout:30000})
    const e=p.locator('.vorschlaege')
    assert.ok(await e.evaluate(s=>s.scrollWidth<=s.clientWidth))
    await e.getByLabel('Kommentar zur Fassung').fill('Auf dem Handy ist das Ziel erkennbar.')
    await e.getByRole('button',{name:'Kommentieren',exact:true}).click()
    await e.locator('.v-kommentare article').waitFor()
    const gelesen=await rufen('fassung_lesen',{id,commit:f.commit})
    assert.equal(gelesen.kommentare[0].inhalt,'Auf dem Handy ist das Ziel erkennbar.')
    await e.getByRole('button',{name:'Weiterbearbeiten'}).click()
    const d=p.locator('.vorschlagsdialog')
    assert.equal(await d.locator('[data-lokal]').count(),0)
    await d.getByLabel('Was ändert sich?').fill('Der Text ist eindeutig.')
    await d.getByRole('button',{name:'Vorschlag teilen'}).click()
    await d.waitFor({state:'detached',timeout:30000})
    const l=await rufen('vorschlaege_lesen',{id})
    assert.equal(l.fassungen[1].eltern,f.commit)
    assert.equal(l.fassungen[1].kommentare,0)
    assert.equal(l.fassungen[0].kommentare,1)
  } finally {await client.close()}
}
