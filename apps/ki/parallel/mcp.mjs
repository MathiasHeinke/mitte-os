// Mitgliedschaft über einen eigenen, auf eine Aufgabe beschränkten MCP-
// Dienst. Keine Weiterleitung an das öffentliche MITTE oder an Codex.
// Transport: ausschließlich HTTPS auf Loopback, bei Bedarf via SSH-Tunnel.
import {McpServer,WebStandardStreamableHTTPServerTransport} from '@modelcontextprotocol/server'
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client'
import {createServer,request} from 'node:https'
import {X509Certificate,randomUUID} from 'node:crypto'
import {checkServerIdentity} from 'node:tls'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {z} from 'zod'
import {basis} from '../quellen.mjs'
import {werkzeuge,code,id,schluessel,abdruck} from './raum.mjs'
import {Hinweis,pruefe} from '../modelle.mjs'

const rechner='127.0.0.1'
const paar=z.strictObject({id,raum:id})
const bewerbung=z.strictObject({ticket:code,zugang:code,basis:abdruck})
const anschluss=z.int().min(1024).max(65535)
const max=260000
const keinZugriff='Kein Zugriff. Die Einladung ist verbraucht oder der Zugang ist abgelaufen bzw. widerrufen.'
const keinNetz='Der Arbeitsraum antwortet nicht. Bitte Host, Tunnel und lokale Verbindung prüfen.'

function zertifikat(ordner) {
  const datei=join(ordner,'konferenz.json')
  let cfg
  if(!existsSync(datei)) {
    const dir=join(ordner,randomUUID())
    mkdirSync(dir,{recursive:true,mode:0o700})
    const input='[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\nCN=MITTE Lokal\n'+
      '[ext]\nsubjectAltName=IP:127.0.0.1\nbasicConstraints=critical,CA:FALSE\n'+
      'keyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n'
    try {
      // Die Linux-Prüfumgebung kann Nodes Socket nicht als /dev/stdin
      // erneut öffnen. Die Konfiguration enthält nur die lokalen Vorgaben.
      writeFileSync(join(dir,'lokal.cnf'),input,{flag:'wx',mode:0o600})
      execFileSync('openssl',['req','-new','-newkey','rsa:2048','-nodes','-x509','-sha256','-days','365',
        '-config','lokal.cnf','-keyout','privat.key','-out','lokal.crt'],{cwd:dir,timeout:10000,
          env:{PATH:'/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin'},stdio:'ignore'})
    } catch {throw new Hinweis('Das Zertifikat für Einladungen benötigt OpenSSL.',503)}
    cfg={dir,port:0}
  } else cfg=JSON.parse(readFileSync(datei,'utf8'))
  const cert=readFileSync(join(cfg.dir,'lokal.crt')),key=readFileSync(join(cfg.dir,'privat.key'))
  const altePorts=cfg.altePorts??[]
  return {cert,key,port:cfg.port,altePorts,speichern:port=>{
    if(port===cfg.port) return
    if(cfg.port) altePorts.push(cfg.port)
    writeFileSync(datei,JSON.stringify({...cfg,port,altePorts}),{flag:cfg.port?'w':'wx',mode:0o600})
  }}
}

async function lesen(strom) {
  const teile=[]
  let menge=0
  for await(const teil of strom) {
    menge+=teil.length
    pruefe(menge<=max,'Anfrage zu groß.',413)
    teile.push(teil)
  }
  return Buffer.concat(teile)
}

function mcp(raeume,zugang) {
  const server=new McpServer({name:'mitte-arbeitsraum',version:'1.0.0'})
  for(const [name,w] of Object.entries(werkzeuge)) {
    server.registerTool(name,{title:w.titel,inputSchema:w.eingabe,annotations:{
      readOnlyHint:name!=='fassung_teilen',destructiveHint:false,openWorldHint:false
    }},async eingabe=>{
      try {
        const wert=raeume.aufruf(raeume.berechtigt(zugang),name,eingabe)
        return {content:[{type:'text',text:JSON.stringify(wert)}]}
      } catch(e) {
        const status=e instanceof Hinweis?e.status:400
        return {isError:true,content:[{type:'text',text:String(status)}]}
      }
    })
  }
  return server
}

export async function anbieten(ordner,raeume) {
  const tls=zertifikat(ordner)
  const server=createServer({key:tls.key,cert:tls.cert,minVersion:'TLSv1.2',requestTimeout:12000},async(req,res)=>{
    const antwort=(status,obj)=>{
      res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'})
      res.end(JSON.stringify(obj))
    }
    try {
      if(req.headers.origin || ![server.address().port,...tls.altePorts].some(port=>req.headers.host===rechner+':'+port)) return antwort(403,{})
      if(!['/mcp','/beitreten'].includes(req.url)) return antwort(404,{})
      if(req.method!=='POST') return antwort(405,{})
      if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) return antwort(415,{})
      const body=JSON.parse((await lesen(req)).toString())
      if(req.url==='/beitreten') {
        const b=bewerbung.parse(body)
        return antwort(200,raeume.beitreten(b.ticket,b.zugang,b.basis))
      }
      const zugang=/^Bearer ([\w-]{43})$/.exec(req.headers.authorization??'')?.[1]
      pruefe(zugang,'Keine Mitgliedschaft.',403)
      raeume.berechtigt(zugang)
      const headers=new Headers()
      for(const k of ['accept','content-type','mcp-protocol-version','mcp-method','mcp-name'])
        if(req.headers[k]) headers.set(k,req.headers[k])
      const r=new Request('https://'+req.headers.host+'/mcp',{method:'POST',headers,body:JSON.stringify(body)})
      const s=mcp(raeume,zugang)
      const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true})
      try {
        await s.connect(transport)
        const ergebnis=await transport.handleRequest(r,{parsedBody:body})
        res.writeHead(ergebnis.status,{...Object.fromEntries(ergebnis.headers),'cache-control':'no-store'})
        res.end(Buffer.from(await ergebnis.arrayBuffer()))
      } finally {await s.close()}
    } catch(e) {if(!res.headersSent) antwort(e instanceof Hinweis?e.status:400,{})}
  })
  server.on('tlsClientError',()=>{})
  const starten=async port=>{
    server.listen(port,rechner)
    await once(server,'listening')
  }
  try {
    try {await starten(tls.port)}
    catch(e) {
      if(e.code!=='EADDRINUSE'||!tls.port) throw e
      await starten(0)
    }
    const port=server.address().port
    tls.speichern(port)
    const zert=new X509Certificate(tls.cert).raw.toString('base64url')
    return {port,vorher:tls.port!==port?tls.port:0,einladung:ticket=>['MITTE1',port,zert,ticket].join('.'),schliessen:()=>{
      server.close()
      server.closeAllConnections()
    }}
  } catch {server.close();throw new Hinweis('Der lokale Anschluss des Arbeitsraums ist nicht verfügbar.',503)}
}

function gegenstelle(zert,port,tunnel=port) {
  anschluss.parse(tunnel)
  anschluss.parse(port)
  const cert=new X509Certificate(Buffer.from(zert,'base64url'))
  pruefe(cert.checkIP(rechner) && !cert.ca,'Ungültiges Einladungszertifikat.')
  const ziel='https://'+rechner+':'+tunnel
  const abruf=async(url,opt={})=>{
    const u=new URL(String(url))
    pruefe(u.origin===ziel && ['/mcp','/beitreten'].includes(u.pathname),'Unzulässiges Ziel.')
    if(opt.method!=='POST') return new Response(null,{status:405})
    const headers=Object.fromEntries(new Headers(opt.headers))
    headers.host=rechner+':'+port
    return new Promise((ok,nein)=>{
      const req=request(u,{method:'POST',headers,agent:false,ca:cert.toString(),rejectUnauthorized:true,
        checkServerIdentity:(host,peer)=>checkServerIdentity(host,peer)||
          (!cert.raw.equals(peer.raw)?new Error('Anderer Host.'):undefined),
        signal:AbortSignal.any([AbortSignal.timeout(11000),...opt.signal?[opt.signal]:[]])},res=>{
        lesen(res).then(puffer=>{
          try {ok(new Response(puffer.length?puffer:null,{status:res.statusCode,headers:{'content-type':res.headers['content-type']||'application/json'}}))}
          catch {nein(new Hinweis(keinNetz,503))}
        },nein)
      })
      req.on('error',()=>nein(new Hinweis(keinNetz,503)))
      req.end(opt.body)
    })
  }
  return {ziel,abruf}
}

export async function beitreten(einladung,{tunnel,zugang=schluessel()}={}) {
  const mat=/^MITTE1\.(\d{4,5})\.([\w-]{256,3100})\.([\w-]{43})$/.exec(einladung)
  pruefe(mat,'Bitte die vollständige Einladung einfügen.')
  const [,nummer,zert,ticket]=mat,port=Number(nummer)
  const {ziel,abruf}=gegenstelle(zert,port,tunnel)
  const res=await abruf(ziel+'/beitreten',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({ticket,zugang,basis})})
  pruefe(res.status!==409,'Die Quellstände passen nicht zusammen. Die Einladung wurde nicht verbraucht.',409)
  pruefe(res.ok,keinZugriff,403)
  const p=paar.parse(await res.json())
  return {...p,zert,port,tunnel,zugang}
}

export async function aufrufen(verbindung,name,werte={}) {
  const {ziel,abruf}=gegenstelle(verbindung.zert,verbindung.port,verbindung.tunnel)
  const client=new Client({name:'mitte-teilnehmer',version:'1.0.0'})
  const transport=new StreamableHTTPClientTransport(new URL(ziel+'/mcp'),{
    requestInit:{headers:{Authorization:'Bearer '+verbindung.zugang},redirect:'error'},
    onInsufficientScope:'throw',fetch:async(url,opt)=>{
      const res=await abruf(url,opt)
      if(res.status===403) throw new Hinweis(keinZugriff,403)
      return res
    }
  })
  try {
    await client.connect(transport)
    const r=await client.callTool({name,arguments:werkzeuge[name].eingabe.parse(werte)})
    const t=r.content?.[0]
    if(r.isError) {
      const status=Number(t?.text)
      throw new Hinweis(status===403?keinZugriff:status===409?'Die Aufgabe oder Fassung hat sich geändert. Bitte neu laden.':'Anfrage an den Arbeitsraum abgelehnt.',status===403?403:409)
    }
    pruefe(t?.type==='text' && t.text.length<=max,'Unvollständige Antwort.',502)
    const ergebnis=werkzeuge[name].ausgabe.safeParse(JSON.parse(t.text))
    pruefe(ergebnis.success,'Ungültige Daten im Arbeitsraum.',502)
    return ergebnis.data
  } catch(e) {throw e instanceof Hinweis?e:new Hinweis(keinNetz,503)}
  finally {await client.close().catch(()=>{})}
}
