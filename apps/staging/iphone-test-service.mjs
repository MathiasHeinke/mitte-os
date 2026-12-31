// Separate entry point for a private HTTPS test rig behind a local TLS proxy. Uses neither
// the Render settings nor the login simulated in the automated test.
import {once} from 'node:events'
import {z} from 'zod'
import pg from 'pg'
import {conferenceAccess} from '../api/conference.mjs'
import {service} from './service.mjs'
import {provider} from './supabase.mjs'
import {mobileConfiguration} from './mobile.mjs'

const settings=z.object({
  MITTE_PROBE_DOMAIN:z.string().regex(/^iphone-test(?:\.[a-z0-9][a-z0-9-]*)+\.[a-z]{2,}$/),
  MITTE_PROBE_SOCKET:z.string().startsWith('/'),
  MITTE_PROBE_PORT:z.coerce.number().int().min(1024).max(65535),
  MITTE_PROBE_WEITERLEITUNG:z.string().min(32),
  MITTE_PROBE_PUBLIC:z.string().min(20),
  MITTE_PROBE_SECRET:z.string().min(32),
  MITTE_PROBE_IOS:z.string(),
  MITTE_PROBE_VIDEO_URL:z.string().regex(/^wss:\/\/iphone-test-[a-z0-9-]+\.livekit\.cloud$/).optional(),
  MITTE_PROBE_VIDEO_KEY:z.string().min(1).optional(),
  MITTE_PROBE_VIDEO_SECRET:z.string().min(32).optional()
})

export function testState(environment) {
  if (Object.keys(environment).some(k=>/^(MITTE_(?:BETRIEB|STAGING_|SUPABASE_|SES_|SICHERUNG_|TESTVERSAND|IOS$)|LIVEKIT_|RENDER_|PGHOST|PGDATABASE)/.test(k))) {
    throw new Error('Nur eine eigene Umgebung für den iPhone-Prüfstand verwenden.')
  }
  const env=settings.parse(environment)
  const origin='https://'+env.MITTE_PROBE_DOMAIN
  const ios=mobileConfiguration(JSON.parse(env.MITTE_PROBE_IOS),origin)
  let video
  if (env.MITTE_PROBE_VIDEO_URL || env.MITTE_PROBE_VIDEO_KEY || env.MITTE_PROBE_VIDEO_SECRET) {
    video=conferenceAccess({LIVEKIT_URL:env.MITTE_PROBE_VIDEO_URL,LIVEKIT_API_KEY:env.MITTE_PROBE_VIDEO_KEY,
      LIVEKIT_API_SECRET:env.MITTE_PROBE_VIDEO_SECRET})
    if (!video) throw new Error('Zugang zum eigenen LiveKit-Testprojekt prüfen.')
  }
  return {ursprung: origin,ios,video,weiterleitung:env.MITTE_PROBE_WEITERLEITUNG,
    datenbank:{host:env.MITTE_PROBE_SOCKET,port:env.MITTE_PROBE_PORT,user:'mitte_test',database:'mitte_test_iphone',max:5},
    lokal:()=>provider('http://127.0.0.1:54321',env.MITTE_PROBE_PUBLIC,env.MITTE_PROBE_SECRET)}
}

export async function testService({ursprung: origin,ios,weiterleitung: redirect,video},pool,signIn) {
  // Require two specially provisioned accounts and a separate, already migrated schema.
  const {rows}=await pool.query('SELECT mail,uid FROM mitte.konto ORDER BY mail')
  if (rows.length!==2 || rows[0].mail!=='kim@example.org' || rows[1].mail!=='lea@example.org' || !rows.every(k=>k.uid)) {
    throw new Error('Die Prüfdatenbank muss genau die beiden fiktiven Konten enthalten.')
  }
  await pool.query('SELECT g.zugriff,f.nachweis,v.wert,i.fassung FROM mitte.mobil_geraet g,mitte.mobil_freigabe f,mitte.mobil_verbraucht v,mitte.mobil_vorgang i LIMIT 0')
  const storage=await signIn.speicher({einrichten:false})
  // Test operation without sending. Without virus scanning, PDF, Markdown, and videos stay
  // blocked.
  return service({ursprung: origin,ios,weiterleitung: redirect,video,pool,anbieter:signIn,speicher: storage,testbetrieb:true})
}

if (import.meta.main) {
  let pool
  try {
    const probe=testState(process.env)
    pool=new pg.Pool(probe.datenbank)
    const server=await testService(probe,pool,probe.lokal())
    server.listen(8731,'127.0.0.1')
    await once(server,'listening')
    console.log('Privater iPhone-Prüfdienst auf 127.0.0.1:8731 bereit.')
    const finish=()=>server.close(()=>pool.end())
    process.once('SIGINT',finish)
    process.once('SIGTERM',finish)
  } catch {
    // Zod errors can contain values from the environment.
    console.error('iPhone-Prüfstand nicht gestartet. Prüfe getrennte Umgebung, Datenbank, Testkonten und lokalen Speicher.')
    await pool?.end()
    process.exitCode=1
  }
}
