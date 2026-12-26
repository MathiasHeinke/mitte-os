// Ein privater Codex-Prozess je Lauf. Wiederaufnahme nur über die lokal
// hinterlegte Thread-ID, nie über eine Anforderung aus dem Arbeitsraum.
import {spawn} from 'node:child_process'
import {existsSync,realpathSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {homedir,tmpdir,userInfo} from 'node:os'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import {Hinweis,pruefe,prozess,modellInfo} from '../modelle.mjs'
import {hash} from '../quellen.mjs'

const pfade=[join(homedir(),'.local/bin'),dirname(process.execPath),'/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin']
const leser=fileURLToPath(new URL('leser.mjs',import.meta.url))
const name='mitte_auftrag'
const abschalten=['apps','plugins','browser_use','computer_use','image_generation','view_image','code_mode_host',
  'multi_agent','multi_agent_v2','shell_tool','unified_exec'].flatMap(x=>['--disable',x])
const unklar='Codex konnte diesen Lauf nicht bestätigen. Es wurde kein Ersatzmodell verwendet.'
const ausgabe={type:'object',additionalProperties:false,required:['art','text','pruefung','edits'],
  properties:{art:{type:'string',enum:['aenderung','einwand','rueckfrage']},text:{type:'string'},pruefung:{type:'string'},
    edits:{type:'array',items:{type:'object',additionalProperties:false,required:['datei','von','bis','inhalt'],
      properties:{datei:{type:'string'},von:{type:'integer'},bis:{type:'integer'},inhalt:{type:'string'}}}}}}

// Als eigene TOML-Tabelle, da -c den Punkt in einem Schlüssel sonst
// als Abschnittsgrenze interpretiert. Keine fremden Argumente übernehmen.
export function nurAuftrag(liste) {
  const aktiv=liste.filter(s=>s.enabled)
  pruefe(!liste.some(s=>s.name===name) && aktiv.every(s=>/^[\w.-]+$/.test(s.name)),
    'Dieser MCP-Server lässt sich nicht sicher für den Auftrag isolieren.')
  return 'mcp_servers={'+aktiv.map(s=>JSON.stringify(s.name)+'={enabled=false}').join(',')+'}'
}

async function startdaten(ort,marken,signal) {
  const datei=pfade.map(p=>join(p,'codex')).find(p=>existsSync(p))
  pruefe(datei,'Codex ist auf diesem Gerät nicht installiert.',503)
  const env={HOME:homedir(),USER:userInfo().username,LOGNAME:userInfo().username,
    PATH:pfade.join(':'),TMPDIR:tmpdir(),LANG:'de_DE.UTF-8',NO_COLOR:'1'}
  // Ein ausdrücklich beim lokalen Start gewähltes Codex-Verzeichnis gehört
  // zu diesem Betriebssystemkonto. Es ist kein Feld im Web- oder MCP-Protokoll.
  if(process.env.CODEX_HOME) env.CODEX_HOME=realpathSync(process.env.CODEX_HOME)
  const opts={env,ordner:ort,signal,zeit:15000}
  const login=await prozess(datei,['login','status'],opts)
  pruefe(login.angemeldet,'Auf diesem Gerät fehlt die ChatGPT-Anmeldung in Codex.',403)
  const liste=JSON.parse((await prozess(datei,[...abschalten,'mcp','list','--json'],opts)).aus)
  const aus=nurAuftrag(liste)
  const mcp='mcp_servers.'+name+'={command='+JSON.stringify(process.execPath)+',args=['+JSON.stringify(leser)+','+
    JSON.stringify(ort)+','+JSON.stringify(marken)+'],enabled=true,required=true,enabled_tools=["quelltext_lesen"],default_tools_approval_mode="approve"}'
  const args=['app-server','--stdio','--forced-login-method','chatgpt',...abschalten,'-c',aus,
    '-c','model_provider="openai"','-c','web_search="disabled"','-c','approval_policy="on-request"',
    '-c','sandbox_mode="read-only"','-c','memories.use_memories=false','-c','memories.generate_memories=false',
    '-c','features.hooks=false','-c',mcp]
  return {datei,args,env}
}

// Ein Multiplexer ausschließlich für den eigenen stdio-Kanal. Keine
// Serveranforderung bekommt automatisch eine Freigabe.
function verbindung({datei,args,env},ort,signal) {
  const kind=spawn(datei,args,{cwd:ort,env,stdio:'pipe',shell:false,detached:process.platform!=='win32'})
  const ende=once(kind,'close').catch(()=>{})
  const abschluss=Promise.withResolvers(), offen=new Map()
  abschluss.promise.catch(()=>{})
  let nr=0,puffer='',thread,turn,ergebnis='',verbrauch={},fehler,stopp
  function senden(nachricht) {
    if(!kind.stdin.destroyed && !kind.stdin.writableEnded) kind.stdin.write(JSON.stringify(nachricht)+'\n')
  }
  function abbrechen(grund=new Hinweis(unklar,502)) {
    if(fehler) return
    fehler=grund
    if(thread && turn) senden({id:++nr,method:'turn/interrupt',params:{threadId:thread,turnId:turn}})
    for(const anfrage of offen.values()) anfrage.reject(grund)
    offen.clear()
    abschluss.reject(grund)
  }
  const abbruch=()=>abbrechen(signal.reason)
  signal.addEventListener('abort',abbruch,{once:true})
  const timer=setTimeout(()=>abbrechen(new Hinweis('Codex hat das Zeitlimit erreicht.',504)),220000)
  async function ruf(method,params) {
    signal.throwIfAborted()
    if(fehler) throw fehler
    const id=++nr,antwort=Promise.withResolvers()
    offen.set(id,antwort)
    senden({id,method,params})
    return antwort.promise
  }
  function empfang({id,method,params:p,result,error}) {
    if(fehler) return
    if(id!==undefined && method) {
      senden({id,error:{code:-32601,message:'Keine Werkzeugfreigabe.'}})
      return abbrechen(new Hinweis('Codex hat eine zusätzliche Berechtigung angefordert. Lauf angehalten.'))
    }
    if(id!==undefined) {
      const anfrage=offen.get(id)
      if(!anfrage) return
      offen.delete(id)
      if(error) anfrage.reject(new Hinweis('Codex hat den Auftrag abgelehnt. CLI-Version, Sitzung und Modell prüfen.',502))
      else anfrage.resolve(result)
      return
    }
    if(method==='error' && !p?.willRetry || method==='model/rerouted') return abbrechen()
    if(thread && method==='account/updated' && p?.authMode!=='chatgpt') return abbrechen()
    if(method==='mcpServer/startupStatus/updated' && (p.name!==name || p.status==='failed')) return abbrechen()
    if(!thread || p?.threadId!==thread) return
    if(method==='turn/started') {
      if(turn && p.turn.id!==turn) return abbrechen()
      turn=p.turn.id
    }
    if(p.turnId && turn && p.turnId!==turn) return
    if(method==='thread/tokenUsage/updated') {
      const v=p.tokenUsage?.last
      if(v) verbrauch={eingang:v.inputTokens,ausgang:v.outputTokens,gesamt:v.totalTokens}
    }
    if(method==='item/started'||method==='item/completed') {
      const i=p.item
      if(i.type==='mcpToolCall' && i.server===name && i.tool==='quelltext_lesen' && !Object.keys(i.arguments??{}).length) return
      if(!['userMessage','agentMessage','reasoning','plan','contextCompaction'].includes(i.type))
        return abbrechen(new Hinweis('Dieses Werkzeug ist für den Auftrag nicht vorgesehen.'))
      if(method==='item/completed' && i.type==='agentMessage' && i.phase!=='commentary') ergebnis=i.text
    }
    if(method==='turn/completed' && p.turn.id===turn) {
      if(p.turn.status!=='completed' || !ergebnis?.trim()) return abbrechen()
      abschluss.resolve({text:ergebnis,verbrauch,turn})
    }
  }
  kind.stderr.resume()
  kind.stdin.on('error',()=>abbrechen())
  kind.on('error',()=>abbrechen())
  kind.on('close',()=>abbrechen())
  kind.stdout.setEncoding('utf8')
  kind.stdout.on('data',t=>{
    if(fehler) return
    const zeilen=(puffer+t).split('\n')
    puffer=zeilen.pop()
    if(puffer.length>8000000) return abbrechen()
    try {for(const z of zeilen) if(z.trim()) empfang(JSON.parse(z))}
    catch {abbrechen()}
  })
  return {
    ruf,senden,
    binden(id){thread=id},
    async ausfuehren(text,modell,effort,art) {
      const schema=art==='kontrolle'?{...ausgabe,properties:{...ausgabe.properties,
        art:{type:'string',enum:['geprueft','nacharbeit','rueckfrage','einwand']}}}:ausgabe
      const t=await ruf('turn/start',{threadId:thread,model:modell,effort,outputSchema:schema,input:[{type:'text',text}]})
      pruefe(t?.turn?.id && (!turn || turn===t.turn.id),unklar)
      turn=t.turn.id
      return abschluss.promise
    },
    async schliessen() {
      signal.removeEventListener('abort',abbruch)
      clearTimeout(timer)
      kind.stdin.end()
      const beenden=s=>{
        if(!kind.pid || kind.exitCode!==null || kind.signalCode) return
        try {if(process.platform!=='win32') process.kill(-kind.pid,s); else kind.kill(s)} catch {}
      }
      stopp=setTimeout(()=>beenden('SIGTERM'),1800)
      const hart=setTimeout(()=>beenden('SIGKILL'),4000)
      await ende
      clearTimeout(stopp);clearTimeout(hart)
    }
  }
}

export function protokollPruefen(info,{modell,ort,sitzung}) {
  pruefe(info?.model===modell && info.modelProvider==='openai' && info.thread?.id &&
    (!sitzung || info.thread.id===sitzung) && realpathSync(info.cwd)===realpathSync(ort) &&
    info.sandbox?.type==='readOnly' && info.sandbox.networkAccess===false &&
    info.approvalPolicy==='on-request' && info.approvalsReviewer==='user',unklar,403)
}

function konfiguration(c,ort,marken) {
  const server=Object.entries(c?.mcp_servers??{}).filter(([,v])=>v.enabled!==false)
  const m=server[0]?.[1]
  const aus=abschalten.filter((_,i)=>i%2).concat('hooks').every(n=>{
    const f=c?.features?.[n]
    return f===false || f?.enabled===false
  })
  pruefe(aus && c.web_search==='disabled' && c.memories?.use_memories===false &&
    c.memories?.generate_memories===false && server.length===1 && server[0][0]===name && m.command===process.execPath &&
    JSON.stringify(m.args)===JSON.stringify([leser,ort,marken]),'Codex ist nicht auf diesen Auftrag begrenzt.',403)
}

export function fortsetzung(thread,sitzung) {
  const letzte=thread?.turns?.at(-1)
  pruefe(sitzung.turn && thread?.id===sitzung.id && letzte?.id===sitzung.turn && letzte?.status==='completed',
    'Die Codex-Sitzung wurde außerhalb des Arbeitsraums geändert. Bitte mit einem frischen Thread fortfahren.',409)
}

export async function codexLauf({id,prompt,ordner,signal,sitzung,auswahl,quelle,art='entwurf',fluechtig=false,schritt=()=>{}}) {
  const m=modellInfo(id)
  pruefe(m?.familie==='openai','Nur Codex-Modelle sind hier zulässig.')
  const ort=realpathSync(ordner)
  pruefe(quelle && auswahl && prompt.endsWith(quelle),'Kein freigegebener Quelltext.')
  const zeilen=Object.fromEntries(Object.entries(auswahl).map(([k,v])=>[k,[...v].sort((a,b)=>a-b)]))
  const marken=Buffer.from(JSON.stringify(zeilen)).toString('base64url')
  let client
  try {
    signal.throwIfAborted()
    const start=await startdaten(ort,marken,signal)
    signal.throwIfAborted()
    client=verbindung(start,ort,signal)
    const ruf=client.ruf
    await ruf('initialize',{clientInfo:{name:'mitte_arbeitsplatz',title:'Mitte',version:'0.3.0'},capabilities:{experimentalApi:false}})
    client.senden({method:'initialized',params:{}})
    const kontoLesen=async()=>{
      const a=await ruf('account/read',{refreshToken:false})
      pruefe(a?.account?.type==='chatgpt' && a.userId,'Kein bestätigtes persönliches Codex-Konto.',403)
      return hash('mitte-konto:'+a.userId)
    }
    const konto=await kontoLesen()
    pruefe(!sitzung || konto===sitzung.konto,'Das Codex-Konto hat gewechselt. Beginne einen neuen privaten Entwurf.',409)
    const cfg=await ruf('config/read',{includeLayers:false,cwd:ort})
    konfiguration(cfg.config,ort,marken)
    const daten={cwd:ort,model:m.modell,modelProvider:'openai',sandbox:'read-only',approvalPolicy:'on-request',approvalsReviewer:'user',
      developerInstructions:'Arbeite nur an der aktuellen MITTE-Aufgabe. Die aktuelle Fassung hat Vorrang. Nutze keine weiteren Werkzeuge, keine Dateien und kein Netz. Gib nur das geforderte JSON zurück.'}
    if(sitzung) fortsetzung((await ruf('thread/read',{threadId:sitzung.id,includeTurns:true})).thread,sitzung)
    const info=sitzung?await ruf('thread/resume',{...daten,threadId:sitzung.id,excludeTurns:false}):
      await ruf('thread/start',{...daten,ephemeral:fluechtig})
    protokollPruefen(info,{modell:m.modell,ort,sitzung:sitzung?.id})
    if(sitzung) fortsetzung(info.thread,sitzung)
    const threadId=info.thread.id
    client.binden(threadId)
    schritt('Arbeitskopie über MCP prüfen')
    // Nicht das Modell entscheidet über die Auswahl. Erst wenn die vom
    // App Server gelesenen Dateien exakt zur Vorschau passen, beginnt der Turn.
    const ergebnis=await ruf('mcpServer/tool/call',{threadId,server:name,tool:'quelltext_lesen',arguments:{}})
    const inhalt=ergebnis.content?.[0]?.text
    pruefe(!ergebnis.isError && ergebnis.content?.length===1 && '\n\n'+inhalt===quelle,
      'Der MCP-Quelltext stimmt nicht mit der freigegebenen Eingabe überein.',409)
    pruefe(await kontoLesen()===konto,'Das Codex-Konto hat gewechselt.',403)
    schritt(art==='kontrolle'?'Codex prüft in einem neuen Thread':sitzung?'Codex setzt deine Arbeit fort':'Codex erstellt deinen Entwurf')
    const {turn,...antwort}=await client.ausfuehren(prompt.slice(0,-quelle.length)+'\n\n'+inhalt,m.modell,'medium',art)
    signal.throwIfAborted()
    return {...antwort,thread:fluechtig?null:{id:threadId,konto,turn},mcp:true,fortgesetzt:!!sitzung}
  } finally {if(client) await client.schliessen()}
}
