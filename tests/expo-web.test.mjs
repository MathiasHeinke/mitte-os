import { resolveLink } from '../apps/expo/src/domain/links.ts'
import { allowEmptyStyle, expoWeb, isDesktopApp, isPorted } from '../apps/staging/expo-web.mjs'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const chrome='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

test('The Expo web app stays off until it is switched on',()=>{
  assert.equal(expoWeb({}),null)
  assert.equal(expoWeb({MITTE_WEB:'alt'}),null)
})

test('A missing export stops the start with a clear message',()=>{
  assert.throws(()=>expoWeb({MITTE_WEB:'expo'},join(tmpdir(),'mitte-no-export')),/export:web/)
})

test('Only exported files are delivered',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'mitte-expo-'))
  t.after(()=>rm(folder,{recursive:true}))
  await mkdir(join(folder,'_expo','js'),{recursive:true})
  await writeFile(join(folder,'index.html'),'<div id="root"></div>')
  await writeFile(join(folder,'metadata.json'),'{}')
  await writeFile(join(folder,'_expo','js','[id]-abc.js'),'1')
  const web=expoWeb({MITTE_WEB:'expo'},folder)
  assert.equal(web.file('/os/_expo/js/%5Bid%5D-abc.js').content.toString(),'1')
  assert.equal(web.file('/os/_expo/js/[id]-abc.js').format,'text/javascript; charset=utf-8')
  for (const path of ['/os/_expo/../index.html','/os/_expo/%2e%2e/index.html','/os/_expo/%','/os/index.html','/os/metadata.json','/os/mitte.js']) {
    assert.equal(web.file(path),null,path)
  }
  assert.match(web.page('/os/start','',chrome),/root/)
  assert.equal(web.page('/os/termine','',chrome),null)
})

test('The server and the app agree on which addresses are ported',()=>{
  const id='04abcde0-1234-41bc-beef-001122334456'
  const paths=['start','konto','abgeschlossen','aufgaben','aufgaben/meine','aufgaben/alle','aufgabe/'+id,'fragen','fragen/vorstellungen','frage/'+id,
    'frage/neu','nachrichten','nachrichten/neu','nachrichten/mitglied-Kim%20Beispiel','nachrichten/gruppe-'+id,'mitglieder','mitglieder/3']
  const previous=['termine','termine/'+id,'konferenz/'+id,'aufgaben/roadmap','aufgaben/erstellt/1','fragen/'+id,'konto/sicherheit','konto/profil',
    'mitglieder/bewerbungen','mitglieder/bewerbungen/1','wissen','projekt/'+id,'teams','abstimmungen','entscheidungen','frage/neu?abstimmung=1']
  for (const [list,expected] of [[paths,true],[previous,false]]) for (const path of list) {
    const url=new URL('/os/'+path,'https://mitte.de')
    assert.equal(isPorted(url.pathname,url.search,chrome),expected,path)
    assert.equal(resolveLink('/os/'+path).kind,expected?'app':'web',path)
  }
})

test('Desktop apps keep the interface with their system integration',()=>{
  assert.equal(isDesktopApp(chrome),false)
  assert.equal(isDesktopApp(chrome.replace('Chrome/140','Electron/40.0.0 Chrome/140')),true)
  assert.equal(isDesktopApp('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'),true)
  assert.equal(isDesktopApp('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'),false)
  assert.equal(isDesktopApp('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'),false)
  assert.equal(isDesktopApp(undefined),false)
})

test('The content security policy only gains the empty style element',()=>{
  const policy=allowEmptyStyle("default-src 'self'; style-src 'self'")
  assert.equal(policy,"default-src 'self'; style-src 'self' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='")
  assert.doesNotMatch(policy,/unsafe-inline/)
})
