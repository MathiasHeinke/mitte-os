import { createClient } from '@supabase/supabase-js'
import { pruefe } from './regeln.mjs'

const optionen={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
function daten(antwort) {
  if (antwort.error) throw antwort.error
  return antwort.data
}

export function anbieter(url,oeffentlich,geheim) {
  // Der privilegierte Client erhält nie die Sitzung eines Mitglieds.
  const dienst=createClient(url,geheim,optionen)
  const admin=dienst.auth.admin
  return {
    async registrieren(email,password) {
      return daten(await admin.createUser({email,password,email_confirm:true})).user.id
    },
    async passwort(uid,password) {
      daten(await admin.updateUserById(uid,{password}))
    },
    async anmelden(konto,password) {
      const {auth}=createClient(url,oeffentlich,optionen)
      const {data,error}=await auth.signInWithPassword({email:konto.mail,password})
      pruefe(!error && data.user.id===konto.uid && data.user.email_confirmed_at,401)
      const faktoren=daten(await auth.mfa.listFactors())
      let faktor=faktoren.totp.find(f=>f.status==='verified')
      let uri
      if (!faktor) {
        for (const f of faktoren.all.filter(f=>f.status==='unverified')) {
          daten(await auth.mfa.unenroll({factorId:f.id}))
        }
        faktor=daten(await auth.mfa.enroll({factorType:'totp',issuer:'MITTE OS'}))
        uri=faktor.totp.uri
      }
      return {uri,async bestaetigen(code) {
        const {error}=await auth.mfa.challengeAndVerify({factorId:faktor.id,code})
        if (error) return false
        const stufe=daten(await auth.mfa.getAuthenticatorAssuranceLevel())
        const gueltig=stufe.currentLevel==='aal2'
        await auth.signOut({scope:'local'})
        return gueltig
      }}
    },
    async speicher({einrichten=true}={}) {
      const name='mitte-staging'
      const vorhanden=daten(await dienst.storage.listBuckets()).find(b=>b.id===name)
      const formate=['image/png','image/jpeg','image/webp','image/avif','image/gif',
        'video/mp4','video/webm','video/quicktime']
      if (!vorhanden) {
        pruefe(einrichten,503)
        daten(await dienst.storage.createBucket(name,{public:false,fileSizeLimit:10485760,
          allowedMimeTypes:formate}))
      }
      const eimer=daten(await dienst.storage.getBucket(name))
      pruefe(eimer.public===false,503)
      if (!formate.every(typ=>eimer.allowed_mime_types?.includes(typ))) {
        pruefe(einrichten,503)
        daten(await dienst.storage.updateBucket(name,{public:false,fileSizeLimit:eimer.file_size_limit??10485760,
          allowedMimeTypes:[...new Set([...(eimer.allowed_mime_types||[]),...formate])]}))
      }
      const dateien=dienst.storage.from(name)
      return {
        async schreiben(b) { daten(await dateien.upload(b.pfad,b.puffer,{contentType:b.format,upsert:false})) },
        async lesen(pfad) { return Buffer.from(await daten(await dateien.download(pfad)).arrayBuffer()) },
        async entfernen(pfad) { daten(await dateien.remove([pfad])) }
      }
    }
  }
}
