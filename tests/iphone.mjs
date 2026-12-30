import assert from 'node:assert/strict'
import {randomBytes,createHash} from 'node:crypto'

// Wie die iOS-Systemanmeldung, aber ausschließlich gegen den Prüfserver auf dem eigenen Rechner.
export const iosTest=()=>({minimumBuild:1,latestBuild:2,latestVersion:'1.0.1',updateUrl:'https://apps.apple.com/de/app/id12345678'})
export const client_id='mitte-ios'
export const pruefwert=()=>randomBytes(32).toString('base64url')
export const nachweis=wert=>createHash('sha256').update(wert).digest('base64url')
export const ziel='https://mitte.de/api/v1/auth/callback'
export function anfrage(ort,pfad,body,method,headers={}) {
  assert.match(ort,/^http:\/\/127\.0\.0\.1:\d+$/)
  return fetch(ort+pfad,{method:method??(body===undefined?'GET':'POST'),redirect:'manual',
    headers:{'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)})
}

export function start(code_verifier,state,build=1,mehr={}) {
  return '/api/v1/auth/authorize?'+new URLSearchParams({client_id,redirect_uri:ziel,response_type:'code',
    code_challenge_method:'S256',code_challenge:nachweis(code_verifier),state,build,...mehr})
}
export async function freigabe({browser},{mail,passwort,build=1,aktion='erlauben'}) {
  const b=browser(), code_verifier=pruefwert(),state=pruefwert()
  const schritt=await b(start(code_verifier,state,build))
  assert.equal(schritt.status,303)
  const weg=schritt.headers.get('location')
  assert.match(weg,/^\/os\/iphone\/[\w-]{43}$/)
  const anmeldung=await b(weg)
  assert.equal(anmeldung.status,303)
  const weiter=new URL(anmeldung.headers.get('location'),ziel).searchParams.get('weiter')
  assert.equal(weiter,weg)
  assert.equal((await b('/anmelden',{mail,passwort,weiter})).status,303)
  const login=await b('/zweiter-faktor',{code:'123456'})
  assert.equal(login.headers.get('location'),weg)
  const html=await (await b(weg)).text()
  const formular=html.match(/name="formular" value="([\w-]{43})"/)?.[1]
  assert.ok(formular)
  const daten={formular,aktion}
  const freigabe=await b('/api/v1/auth/authorize',daten)
  assert.equal(freigabe.status,303)
  const ruecksprung=new URL(freigabe.headers.get('location'),ziel)
  const parameter=ruecksprung.searchParams
  assert.equal(ruecksprung.origin+ruecksprung.pathname,ziel)
  assert.equal(parameter.get('state'),state)
  assert.equal(parameter.get('iss'),new URL(ziel).origin)
  return {b,daten,fehler:parameter.get('error'),token:{client_id,grant_type:'authorization_code',
    code_verifier,code:parameter.get('code'),redirect_uri:ziel}}
}
export async function iphone(u,optionen) {
  const {token,b}=await freigabe(u,optionen)
  const header={'X-Mitte-Build':String(optionen.build??1)}
  const r=await anfrage(u.ort,'/api/v1/auth/token',token,'POST',header)
  assert.equal(r.status,200)
  const daten=await r.json()
  const aufruf=(pfad,body,method,weitere={})=>anfrage(u.ort,pfad,body,method,
    {...header,Authorization:'Bearer '+daten.access_token,...weitere})
  return {...daten,aufruf,b}
}
