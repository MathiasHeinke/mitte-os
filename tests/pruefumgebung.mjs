import { registrierung } from './profil.mjs'
import pg from 'pg'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { dienst } from '../apps/staging/dienst.mjs'

export async function pruefumgebung(t,port=0,geschlossen=false,testbetrieb=false) {
  const host=process.env.MITTE_TEST_SOCKET
  if (!host?.startsWith('/')) throw new Error('MITTE_TEST_SOCKET muss auf einen lokalen PostgreSQL-Socket zeigen.')
  const name='mitte_test_'+randomUUID().replaceAll('-','')
  const verbindung={host,port:Number(process.env.MITTE_TEST_PORT||5432),user:process.env.USER}
  const instanz=new pg.Client({...verbindung,database:'postgres'})
  await instanz.connect()
  await instanz.query('CREATE DATABASE '+name)
  const pool=new pg.Pool({...verbindung,database:name})
  let server
  t.after(async()=>{
    await server?.postausgang.warten()
    await pool.end()
    await instanz.query('DROP DATABASE '+name)
    await instanz.end()
  })
  const schema=await readFile(new URL('../apps/staging/schema.sql',import.meta.url),'utf8')
  await pool.query(schema)
  await pool.query(schema)
  const post=[],konten=new Map(),dateien=new Map()
  const speicher={
    async schreiben(b){dateien.set(b.pfad,b.puffer)},
    async lesen(pfad){return dateien.get(pfad)},
    async entfernen(pfad){dateien.delete(pfad)}
  }
  const versand={
    erlaubt:mail=>mail.endsWith('@example.org'),
    async senden(mail,titel,text,html,optionen){post.push({mail,titel,text,html,optionen})}
  }
  const anbieter={
    async registrieren(mail,pw) {
      const uid=randomUUID()
      konten.set(uid,pw)
      return uid
    },
    async passwort(uid,pw){konten.set(uid,pw)},
    async anmelden(k,pw) {
      if (konten.get(k.uid)!==pw) throw Object.assign(new Error(),{status:401})
      return {uri:'otpauth://totp/Test?secret=TESTWERT',bestaetigen:async code=>code==='123456'}
    }
  }
  const ursprung='http://127.0.0.1:'+port
  server=dienst({pool,anbieter:geschlossen?null:anbieter,speicher,versand,ursprung,testbetrieb})
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const ort='http://127.0.0.1:'+server.address().port
  function browser() {
    const cookies=new Map()
    return async (weg,felder,profil,origin=ursprung)=>{
      const headers={cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),origin}
      let method='GET',body
      if (profil) {
        method=['/api/einladung','/api/einladungslink'].includes(weg)?'POST':'PUT'
        headers['content-type']='application/json'
        headers['x-mitte-profil']=String(profil)
        if (felder instanceof FormData) {
          delete headers['content-type']
          body=felder
        } else if (method==='POST') {
          delete headers['content-type']
          body=new URLSearchParams(felder)
        } else body=JSON.stringify(felder)
      } else if (felder) {
        method='POST'
        body=weg==='/einladung/abschliessen'?registrierung(felder):new URLSearchParams(felder)
      }
      const r=await fetch(ort+weg,{method,headers,body,redirect:'manual'})
      for (const keks of r.headers.getSetCookie()) {
        const [name,wert]=keks.split(';')[0].split('=')
        cookies.set(name,wert)
      }
      return r
    }
  }
  return {pool,ort,versand,post,speicher,dateien,browser,ursprung,anbieter,name,ausgang:server.postausgang,konten}
}
