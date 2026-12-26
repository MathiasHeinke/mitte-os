// Die App bietet nur direkt erreichbare lokale Modelle oder eine geprüfte
// CLI-Anmeldung an. Keine API-Schlüssel, freien Adressen oder Ersatzanbieter.
import {spawn} from 'node:child_process'
import {existsSync, mkdtempSync, realpathSync} from 'node:fs'
import {homedir, tmpdir, userInfo} from 'node:os'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {z} from 'zod'

export class Hinweis extends Error {
  constructor(text,status=400) {super(text); this.status=status}
}
export function pruefe(ok,text,status) {
  if(!ok) throw new Hinweis(text,status)
}
const max=1500000
let ort
const arbeitsort=()=>ort??=mkdtempSync(join(tmpdir(),'mitte-ki-'))
const pfade=[join(homedir(),'.local/bin'),dirname(process.execPath),'/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin']
const programm=name=>pfade.map(p=>join(p,name)).find(p=>existsSync(p))
const umgebung=()=>({HOME:homedir(),USER:userInfo().username,LOGNAME:userInfo().username,
  PATH:pfade.join(':'),TMPDIR:tmpdir(),LANG:'de_DE.UTF-8',NO_COLOR:'1'})

// Eine Aufgabe kann weder das Programm noch dessen Argumente bestimmen.
// Erst nach dem Ende des Prozesses darf eine zweite Ausführung beginnen.
export async function prozess(datei,args,{eingabe='',signal,zeit=120000,ereignis,protokoll,ordner=arbeitsort(),env=umgebung(),grenze=max}={}) {
  signal?.throwIfAborted()
  pruefe(datei,'Das lokale Programm fehlt.',503)
  return new Promise((ok,nein)=>{
    let aus='',fehler='',rest='',abbruch
    const kind=spawn(datei,args,{cwd:ordner,env,shell:false,stdio:'pipe',detached:process.platform!=='win32'})
    const stoppen=()=>{
      if(!kind.pid || kind.exitCode!==null) return
      const senden=s=>{
        try {if(process.platform!=='win32') process.kill(-kind.pid,s); else kind.kill(s)} catch {}
      }
      senden('SIGTERM')
      abbruch??=setTimeout(()=>senden('SIGKILL'),3000)
    }
    const timer=setTimeout(()=>{fehler='Die lokale Anfrage hat zu lange gedauert.'; stoppen()},zeit)
    signal?.addEventListener('abort',stoppen,{once:true})
    kind.stdout.setEncoding('utf8')
    kind.stdout.on('data',teil=>{
      if(fehler) return
      aus+=teil
      if(aus.length>grenze){fehler='Die Antwort war zu lang.';return stoppen()}
      if(!ereignis) return
      const zeilen=(rest+teil).split('\n')
      rest=zeilen.pop()
      for(const zeile of zeilen) {
        try {if(zeile.trim()) ereignis(JSON.parse(zeile))}
        catch(e){fehler=e instanceof Hinweis?e.message:'Die CLI-Antwort war ungültig.';return stoppen()}
      }
    })
    let diagnose='',kopf='',zeilenrest=''
    kind.stderr.setEncoding('utf8')
    kind.stderr.on('data',s=>{
      if(kopf.length<1400) kopf=(kopf+s).slice(0,1400)
      diagnose=(diagnose+s).slice(-1800)
      if(!protokoll||fehler) return
      const zeilen=(zeilenrest+s).split('\n')
      zeilenrest=zeilen.pop()
      try {
        pruefe(zeilenrest.length<=max,'Zu lange Statusmeldung.')
        for(const z of zeilen) protokoll(z.replace(/\r$/,''))
      } catch(e) {fehler=e instanceof Hinweis?e.message:'Unbekannte CLI-Ausgabe.'; stoppen()}
    })
    kind.on('error',()=>{
      fehler='Die lokale Anwendung ließ sich nicht starten.'
      if(!kind.pid) {
        clearTimeout(timer)
        signal?.removeEventListener('abort',stoppen)
        nein(new Hinweis(fehler,503))
      }
    })
    kind.stdin.on('error',()=>{})
    kind.stdin.end(eingabe)
    kind.on('close',code=>{
      clearTimeout(timer)
      clearTimeout(abbruch)
      signal?.removeEventListener('abort',stoppen)
      if(signal?.aborted) return nein(signal.reason)
      if(!fehler && protokoll && zeilenrest) {
        try {protokoll(zeilenrest)} catch {fehler='Unvollständige CLI-Ausgabe.'}
      }
      if(code!==0 || fehler) {
        if(/quota|resource_exhausted|rate limit|usage limit/i.test(diagnose)) fehler='Kontingent dieses Anbieters erschöpft. Bitte später erneut versuchen.'
        return nein(new Hinweis(fehler||'Die CLI hat die Anfrage abgebrochen. Anmeldung und Kontingent prüfen.',503))
      }
      // „codex login status“ schreibt seine Statuszeile auf stderr.
      ok({aus,kopf:kopf.split(/\nuser\r?\n/)[0],angemeldet:/^Logged in using ChatGPT\s*$/m.test(diagnose+'\n'+aus)})
    })
  })
}

async function abo(art,signal) {
  if(art==='codex') {
    const status=await prozess(programm('codex'),['login','status'],{zeit:8000,signal})
    pruefe(status.angemeldet,'Kein ChatGPT-Abo in Codex angemeldet.',403)
  } else {
    const r=await prozess(programm('agy'),['usage','--json'],{zeit:15000,signal})
    const info=JSON.parse(r.aus)
    const gruppe=info.command?.data?.groups?.find(g=>/Gemini/i.test(g.name))
    pruefe(info.status==='SUCCESS' && gruppe?.buckets?.length,'Google-Abo in Antigravity nicht bestätigt.',403)
    pruefe(gruppe.buckets.every(b=>b.remaining_fraction>0),'Gemini-Kontingent erschöpft.',429)
  }
}
function verbrauch(u) {
  const feld=n=>Number.isSafeInteger(n) && n>=0?n:null
  return {eingang:feld(u?.input_tokens??u?.prompt_tokens),ausgang:feld(u?.output_tokens??u?.completion_tokens)}
}
// CLI 0.180: Der Startkopf und die Schrittnamen kommen über stderr.
// Die wörtliche Echo-Ausgabe des Auftrags ist kein Steuerereignis.
export function codexProtokoll(prompt) {
  const eingabe=prompt.split('\n'),antwort=[]
  let index=-1,phase='kopf',gesamt
  const abweichung='Codex meldet einen unerwarteten Schritt. Keine Antwort übernommen.'
  function zeile(l) {
    if(phase==='kopf') {
      if(l==='user') {phase='eingabe';index=0}
      else pruefe(!l.trim() || /^(?:OpenAI Codex v|--------$|workdir: |model: |provider: |approval: |sandbox: |reasoning (?:effort|summaries): |session id: |WARNING: This thread is configured to ask a human|- To )/.test(l),abweichung)
      return
    }
    if(phase==='eingabe') {
      pruefe(l===eingabe[index++],abweichung)
      if(index===eingabe.length) phase='bereit'
      return
    }
    if(!l.trim()) return
    if(phase==='bereit') {
      if(l.startsWith('warning: Code Mode is unavailable because code-mode host is disabled.')) return
      pruefe(l==='codex',abweichung)
      phase='antwort'
      return
    }
    if(phase==='antwort') {
      if(l==='tokens used') {phase='verbrauch';return}
      pruefe(!/^(?:codex|exec|user|tool|mcp|warning|system|file update|thinking)(?:$|[ :])/i.test(l),abweichung)
      antwort.push(l)
      return
    }
    pruefe(phase==='verbrauch' && /^[\d.,\s]+$/.test(l),abweichung)
    gesamt=Number(l.replace(/\D/g,''))
    phase='fertig'
  }
  return {zeile,ende:aus=>{
    pruefe(phase==='fertig' && Number.isSafeInteger(gesamt) && gesamt>0 &&
      antwort.join('\n').trim()===aus.split('\n').filter(l=>l.trim()).join('\n').trim(),abweichung)
    return gesamt
  }}
}

async function codex(modell,prompt,signal) {
  await abo('codex',signal)
  // Die JSONL-Ausgabe von exec weist das verwendete Modell nicht aus.
  // Im Textmodus steht es getrennt von der Antwort im CLI-Startkopf.
  const sperren=['apps','shell_tool','unified_exec','plugins','browser_use','computer_use','image_generation','view_image','code_mode_host']
  const args=['exec','--ignore-user-config','--ephemeral','--sandbox','read-only','--skip-git-repo-check',
    '--no-subagents','--no-read-memories','--web-search','disabled',...sperren.flatMap(x=>['--disable',x]),
    '-c','forced_login_method="chatgpt"','-c','model_provider="openai"',
    '-c','mcp_servers={}','-c','approval_policy="on-request"',
    '--color','never','-m',modell,'--effort','medium','-']
  const protokoll=codexProtokoll(prompt)
  const {aus,kopf}=await prozess(programm('codex'),args,{eingabe:prompt,signal,zeit:180000,protokoll:protokoll.zeile})
  const ort=/^workdir: (.+)$/m.exec(kopf)?.[1]
  pruefe(ort && [arbeitsort(),realpathSync(arbeitsort())].includes(ort) && /^approval: on-request$/m.test(kopf) &&
    /^model: (.+)$/m.exec(kopf)?.[1]===modell && /^provider: openai$/m.test(kopf) &&
    /^sandbox: read-only$/m.test(kopf) && /^reasoning effort: medium$/m.test(kopf) && aus.trim(),
    'Codex hat das gewählte Modell nicht bestätigt. Kein Ergebnis übernommen.',503)
  return {text:aus,verbrauch:{...verbrauch(),gesamt:protokoll.ende(aus)}}
}
async function gemini(modell,prompt,signal) {
  await abo('agy',signal)
  let antwort,bestaetigt=false
  const regeln={toolPermission:'strict',agentMode:'',allowNonWorkspaceAccess:false,permissions:{
    deny:['read_file(*)','write_file(*)','command(*)','unsandboxed(*)','mcp(*)','read_url(*)','execute_url(*)','download_url(*)']}}
  const args=['--no-server','--model',modell,'--effort','high','--sandbox','--disable-slash-commands','--settings',JSON.stringify(regeln),
    '--input-format','stream-json','--output-format','stream-json','--print-timeout','170s','-p','']
  const eingabe=JSON.stringify({event:'user',message:{content:[{type:'text',text:prompt}]}})+'\n'
  await prozess(programm('agy'),args,{eingabe,signal,zeit:185000,ereignis:e=>{
    if(e.event==='init') bestaetigt=e.init?.model===modell
    if(e.event==='step_update' && !['user_input','agent_response','thinking'].includes(e.step_update?.step_type))
      throw new Hinweis('Gemini wollte zusätzliche Werkzeuge verwenden. Die Anfrage wurde beendet.')
    if(e.event==='result') antwort=e.result
  }})
  pruefe(bestaetigt && antwort?.status==='SUCCESS' && antwort.num_turns===1 && antwort.response,
    'Keine bestätigte Einzelantwort von Gemini. Kontingent und Modell prüfen.',503)
  return {text:antwort.response,verbrauch:verbrauch(antwort.usage)}
}

// Keine Umleitung an einen Proxy. Diese Anschlüsse sind ausschließlich
// für lokale, bereits vom Anwender gestartete Inferenzdienste vorgesehen.
const lokaleAnschluesse=[
  {port:8091,modell:'qwen4-35b-heretic',name:'Qwen 4 · 35B',art:'llama.cpp'},
  {port:8093,modell:'qwen4-35b-a3b-mlxfast',name:'Qwen 4 · 35B MLX',art:'MLX'}
]
async function lokal(port,pfad,optionen={}) {
  const res=await fetch('http://127.0.0.1:'+port+'/v1/'+pfad,{...optionen,redirect:'error'})
  if(res.status===503 || res.status===429) throw new Hinweis('Der lokale Dienst ist belegt. Bitte warte, bis der andere Lauf beendet ist.',503)
  pruefe(res.ok,'Das lokale Modell ist nicht erreichbar oder lehnt die Eingabe ab.',503)
  const teile=[]
  let groesse=0
  for await (const teil of res.body) {
    groesse+=teil.length
    pruefe(groesse<max,'Antwort zu groß.')
    teile.push(teil)
  }
  return JSON.parse(Buffer.concat(teile).toString())
}
async function qwen({port,modell},prompt,signal) {
  const liste=await lokal(port,'models',{signal})
  pruefe(liste.data?.some(m=>m.id===modell),'Das gewählte lokale Modell ist nicht geladen.',409)
  const body={model:modell,messages:[{role:'system',content:'Nur das geforderte JSON, kein Markdown, keine Tools.'},
    {role:'user',content:prompt}],stream:false,temperature:0.1,max_tokens:4800,
    chat_template_kwargs:{enable_thinking:false},response_format:{type:'json_object'}}
  const r=await lokal(port,'chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body),signal})
  pruefe(r.model===modell && r.choices?.[0]?.finish_reason!=='length' && r.choices?.[0]?.message?.content,
    'Unbestätigte oder abgeschnittene Modellantwort. Bitte den Auftrag eingrenzen.',503)
  return {text:r.choices[0].message.content,verbrauch:verbrauch(r.usage)}
}

const appleQuelle=fileURLToPath(new URL('Lokal.swift',import.meta.url))
const appleProgramm=()=>join(arbeitsort(),'mitte-sprachmodell')
let kompilieren
async function werkzeugeFuerApple() {
  if(process.platform!=='darwin' || !existsSync('/System/Library/Frameworks/FoundationModels.framework') ||
    !existsSync('/usr/bin/swiftc')) return false
  try {
    const {aus}=await prozess('/usr/bin/xcode-select',['-p'],{zeit:2500})
    return existsSync(aus.trim())
  } catch {return false}
}
async function appleBereit(){
  if(!await werkzeugeFuerApple()) return false
  kompilieren??=(async()=>{
    await prozess('/usr/bin/swiftc',['-parse-as-library',appleQuelle,'-o',appleProgramm()],{zeit:60000})
    const {aus}=await prozess(appleProgramm(),['bereit'],{zeit:7000})
    return aus.trim()==='ja'
  })().catch(()=>false)
  return kompilieren
}

export const katalog=[
  ...lokaleAnschluesse.map(x=>({...x,id:x.modell,familie:'qwen',lokal:true})),
  {id:'apple',name:'Apple · Gerätemodell',familie:'apple',lokal:true,art:'Apple Intelligence'},
  {id:'neon',name:'Gemini Neon · High',modell:'gemini-4-neon-high',familie:'gemini',art:'Google-Abo'},
  {id:'astra',name:'GPT-6.3 Astra',modell:'gpt-6.3-astra',familie:'openai',art:'ChatGPT-Abo'},
  {id:'sol',name:'GPT-6.2 Sol',modell:'gpt-6.2-sol',familie:'openai',art:'ChatGPT-Abo'}
]
export const modellInfo=id=>katalog.find(m=>m.id===id)
export function anbieter() {
  let ablauf=0,liste
  return {
    async auswahl(online,neu=false) {
      if(neu && kompilieren) kompilieren=null
      if(neu || !liste || Date.now()>ablauf) {
        ablauf=Date.now()+60000
        liste=Promise.all(katalog.map(async m=>{
          if(m.familie==='apple') return werkzeugeFuerApple()
          if(!m.lokal) return !!programm(m.familie==='gemini'?'agy':'codex')
          try {
            const r=await lokal(m.port,'models',{signal:AbortSignal.timeout(1600)})
            return r.data.some(e=>e.id===m.modell)
          } catch {return false}
        }))
      }
      const bereit=await liste
      return katalog.map(({id,name,art,lokal,familie},i)=>({id,name,art,lokal:!!lokal,familie,bereit:bereit[i]}))
        .filter(m=>online||m.lokal)
    },
    async rufen(id,prompt,signal,art='frage') {
      const m=modellInfo(id)
      pruefe(m,'Bitte ein vorhandenes Modell wählen.')
      if(m.familie==='gemini') return gemini(m.modell,prompt,signal)
      if(m.familie==='openai') return codex(m.modell,prompt,signal)
      if(m.familie==='qwen') return qwen(m,prompt,signal)
      pruefe(await appleBereit(),'Apple Intelligence ist nicht verfügbar.',503)
      pruefe(art==='frage','Apple steht für Fragen zum Inhalt zur Verfügung.')
      const {aus}=await prozess(appleProgramm(),[art],{signal,eingabe:prompt})
      const r=z.object({text:z.string(),fehler:z.string()}).parse(JSON.parse(aus))
      pruefe(!r.fehler,r.fehler,503)
      return {text:JSON.stringify({art:'antwort',text:r.text}),verbrauch:verbrauch()}
    }
  }
}
