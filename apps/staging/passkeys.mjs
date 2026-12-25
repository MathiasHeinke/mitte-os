import { createHash } from 'node:crypto'
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse,
  verifyRegistrationResponse } from '@simplewebauthn/server'
import { decodeAttestationObject, isoBase64URL } from '@simplewebauthn/server/helpers'
import { z } from 'zod'
import { sitzungPruefen, transaktion } from './daten.mjs'
import { pruefe } from './regeln.mjs'

const frist=300000
const hoechstzahl=10
// ES256, EdDSA und RS256. ML-DSA ist in Node noch experimentell und bleibt daher außen vor.
const verfahren=[-7,-8,-257]
const base64=laenge=>z.string().min(1).max(laenge).regex(/^[\w-]+$/)
const schluessel=antwort=>z.object({id:base64(1400),rawId:base64(1400),type:z.literal('public-key'),
  clientExtensionResults:z.looseObject({}).default({}),response:z.object(antwort)})
const anmeldeantwort=schluessel({clientDataJSON:base64(4000),authenticatorData:base64(2000),signature:base64(2000),
  userHandle:base64(100).nullish()})
const einrichtungsantwort=schluessel({clientDataJSON:base64(4000),attestationObject:base64(12000),
  transports:z.array(z.string().max(20)).max(10).default([])})
const bezeichnung=z.string().trim().min(1).max(60)

// Das Gerät erhält eine feste, zufällig wirkende Kennung statt Name oder Adresse.
const kontokennung=uid=>createHash('sha256').update('passkey:'+uid).digest()

export function passkeyVerwaltung(pool,anbieter,{ursprung,domain},begrenzen) {
  // Bestätigung und Abfrage gehören zur Sitzung und überstehen einen Dienstwechsel.
  async function merken(profil,art,challenge) {
    const r=await pool.query(`UPDATE mitte.sitzung SET passkey_abfrage=$3
      WHERE kennung=$1 AND konto=$2 AND bis>clock_timestamp()`,
    [profil.kennung,profil.id,{art,challenge,bis:Date.now()+frist}])
    pruefe(r.rowCount,401)
  }
  // Sperren und Entnehmen in einem Schritt. Auch bei zwei Fenstern zählt nur der erste Versuch.
  async function einloesen(profil,art) {
    const {rows:[vorher]}=await pool.query(`WITH vorher AS (
      SELECT kennung,passkey_abfrage FROM mitte.sitzung
      WHERE kennung=$1 AND konto=$2 AND bis>clock_timestamp() AND passkey_abfrage IS NOT NULL FOR UPDATE
    ) UPDATE mitte.sitzung s SET passkey_abfrage=NULL FROM vorher WHERE s.kennung=vorher.kennung
      RETURNING vorher.passkey_abfrage AS abfrage`,[profil.kennung,profil.id])
    const abfrage=vorher?.abfrage
    return abfrage?.art===art && abfrage.bis>Date.now()?abfrage.challenge:null
  }
  async function frisch(profil) {
    const {rows:[sitzung]}=await pool.query(`SELECT passkey_bis FROM mitte.sitzung
      WHERE kennung=$1 AND konto=$2 AND bis>clock_timestamp() AND passkey_bis>$3`,
    [profil.kennung,profil.id,new Date(Date.now())])
    pruefe(sitzung,403)
    return sitzung.passkey_bis.getTime()
  }
  const vorhandene=async(db,id)=>(await db.query(
    'SELECT kennung AS id,wege AS transports FROM mitte.passkey WHERE konto=$1',[id])).rows

  function anmeldeabfrage(erlaubt) {
    return generateAuthenticationOptions({rpID:domain,userVerification:'required',timeout:frist,allowCredentials:erlaubt})
  }
  // Liefert nur bei vollständig gültiger Antwort den Passkey samt Konto.
  async function anmeldungPruefen(wert,challenge,konto=null) {
    const antwort=anmeldeantwort.safeParse(wert).data
    if (!antwort || !challenge) return null
    const {rows:[p]}=await pool.query(`SELECT p.kennung,p.schluessel,p.zaehler,k.id,k.uid,k.generation
      FROM mitte.passkey p JOIN mitte.konto k ON k.id=p.konto
      WHERE p.kennung=$1 AND k.aktiv AND ($2::integer IS NULL OR k.id=$2)`,[antwort.id,konto])
    if (!p) return null
    // Ohne vorgegebenes Konto muss das Gerät selbst sagen, zu welchem Konto der Passkey gehört.
    const angabe=antwort.response.userHandle
    if (angabe?angabe!==kontokennung(p.uid).toString('base64url'):konto===null) return null
    const zaehler=Number(p.zaehler)
    try {
      const {verified,authenticationInfo:neu}=await verifyAuthenticationResponse({response:antwort,
        expectedChallenge:challenge,expectedOrigin:ursprung,expectedRPID:domain,requireUserVerification:true,
        credential:{id:p.kennung,publicKey:new Uint8Array(p.schluessel),counter:zaehler}})
      return verified && neu.userVerified?{...p,zaehler,neuerZaehler:neu.newCounter}:null
    } catch { return null }
  }
  // Zwischenzeitlich entfernte oder doppelt eingereichte Passkeys scheitern hier.
  async function verwenden(db,p) {
    const r=await db.query(`UPDATE mitte.passkey SET zaehler=$3,benutzt=now()
      WHERE kennung=$1 AND konto=$2 AND zaehler=$4`,[p.kennung,p.id,p.neuerZaehler,p.zaehler])
    return r.rowCount===1
  }
  async function geschuetzt(profil,arbeit) {
    return transaktion(pool,async db=>{
      const {rows:[k]}=await db.query('SELECT uid FROM mitte.konto WHERE id=$1 FOR UPDATE',[profil.id])
      await sitzungPruefen(db,profil)
      return arbeit(db,k)
    })
  }
  const vermerken=(db,profil,aktion,nummer)=>
    db.query('INSERT INTO mitte.protokoll(konto,aktion,ziel) VALUES($1,$2,$3)',[profil.id,aktion,nummer])

  async function liste(profil) {
    const {rows}=await pool.query(`SELECT nummer,name,synchron,erstellt,benutzt FROM mitte.passkey
      WHERE konto=$1 ORDER BY erstellt,nummer`,[profil.id])
    return rows
  }
  async function pruefung(profil) {
    begrenzen('passkey-abfrage'+profil.id,30)
    const erlaubt=await vorhandene(pool,profil.id)
    pruefe(erlaubt.length,404)
    const optionen=await anmeldeabfrage(erlaubt)
    await merken(profil,'bestaetigen',optionen.challenge)
    return optionen
  }
  async function mitPasswort(profil,felder) {
    begrenzen('login'+profil.mail,10)
    const {passwort,code}=felder
    if (typeof passwort!=='string' || passwort.length>256 || !/^[0-9]{6}$/.test(code)) return false
    const {rows:[k]}=await pool.query('SELECT id,uid,mail FROM mitte.konto WHERE id=$1 AND aktiv AND generation=$2 AND NOT EXISTS (SELECT 1 FROM mitte.rueckweg WHERE konto=$1 AND wechsel IS NOT NULL)',
      [profil.id,profil.generation])
    if (!k?.uid) return false
    try {
      const faktor=await anbieter.anmelden(k,passwort)
      // Ohne bestätigten zweiten Faktor zählt das Passwort allein nicht als Bestätigung.
      return !faktor.uri && await faktor.bestaetigen(code)
    } catch (e) {
      if (e.status===401) return false
      throw e
    }
  }
  async function bestaetigen(profil,felder,merkenFuerPasskey=true) {
    if (felder?.passkey) {
      const p=await anmeldungPruefen(felder.passkey,await einloesen(profil,'bestaetigen'),profil.id)
      pruefe(p && await geschuetzt(profil,db=>verwenden(db,p)),403)
    } else pruefe(await mitPasswort(profil,felder??{}),403)
    if (merkenFuerPasskey) {
      const r=await pool.query(`UPDATE mitte.sitzung SET passkey_bis=$3,passkey_abfrage=NULL
        WHERE kennung=$1 AND konto=$2 AND bis>clock_timestamp()`,
      [profil.kennung,profil.id,new Date(Date.now()+frist)])
      pruefe(r.rowCount,401)
    }
  }
  async function vorbereiten(profil) {
    const bis=await frisch(profil)
    const [{rows:[k]},bisher]=await Promise.all([
      pool.query('SELECT uid FROM mitte.konto WHERE id=$1',[profil.id]),vorhandene(pool,profil.id)])
    pruefe(bisher.length<hoechstzahl,409)
    const optionen=await generateRegistrationOptions({rpName:'MITTE',rpID:domain,
      supportedAlgorithmIDs:verfahren,userID:new Uint8Array(kontokennung(k.uid)),userName:profil.mail,
      userDisplayName:profil.name||profil.mail,attestationType:'none',excludeCredentials:bisher,timeout:frist,
      authenticatorSelection:{residentKey:'required',userVerification:'required'}})
    await merken(profil,'einrichten',optionen.challenge)
    optionen.timeout=bis-Date.now()
    pruefe(optionen.timeout>0,403)
    return optionen
  }
  async function einrichten(profil,wert) {
    await frisch(profil)
    const challenge=await einloesen(profil,'einrichten')
    const antwort=einrichtungsantwort.parse(wert)
    pruefe(challenge)
    let neu
    try {
      // Herstellernachweise werden nicht verlangt. Ihre Prüfung könnte fremde Adressen abrufen.
      const nachweis=decodeAttestationObject(isoBase64URL.toBuffer(antwort.response.attestationObject))
      const art=nachweis.get('fmt')
      pruefe(art==='none' || (art==='packed' && !nachweis.get('attStmt').get('x5c')))
      const ergebnis=await verifyRegistrationResponse({response:antwort,expectedChallenge:challenge,
        expectedOrigin:ursprung,expectedRPID:domain,requireUserVerification:true,supportedAlgorithmIDs:verfahren})
      if (ergebnis.verified) neu=ergebnis.registrationInfo
    } catch {}
    pruefe(neu?.userVerified)
    return geschuetzt(profil,async db=>{
      pruefe((await vorhandene(db,profil.id)).length<hoechstzahl,409)
      const {rows:[p]}=await db.query(`INSERT INTO mitte.passkey(kennung,konto,schluessel,zaehler,wege,synchron,name)
        VALUES($1,$2,$3,$4,$5,$6,COALESCE((SELECT geraet FROM mitte.sitzung WHERE kennung=$7),'Passkey')) RETURNING nummer`,
      [neu.credential.id,profil.id,Buffer.from(neu.credential.publicKey),neu.credential.counter,
        antwort.response.transports,neu.credentialDeviceType==='multiDevice',profil.kennung])
      await vermerken(db,profil,'passkey-eingerichtet',p.nummer)
      return p
    })
  }
  async function benennen(profil,nummer,name) {
    const neu=bezeichnung.parse(name)
    await geschuetzt(profil,async db=>{
      const r=await db.query('UPDATE mitte.passkey SET name=$3 WHERE konto=$1 AND nummer=$2',[profil.id,nummer,neu])
      pruefe(r.rowCount,404)
    })
  }
  async function entfernen(profil,nummer) {
    await frisch(profil)
    await geschuetzt(profil,async db=>{
      const r=await db.query('DELETE FROM mitte.passkey WHERE konto=$1 AND nummer=$2',[profil.id,nummer])
      pruefe(r.rowCount,404)
      await vermerken(db,profil,'passkey-entfernt',nummer)
    })
  }
  return {anmeldeabfrage,anmeldungPruefen,verwenden,liste,pruefung,bestaetigen,vorbereiten,einrichten,benennen,entfernen}
}
