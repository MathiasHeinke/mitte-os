import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { isoCBOR } from '@simplewebauthn/server/helpers'

const b64=wert=>Buffer.from(wert).toString('base64url')
const sha=wert=>createHash('sha256').update(wert).digest()

// Ein Gerät in Software. Jeder Wert lässt sich verfälschen, um die Prüfung im Dienst zu testen.
export function passkeygeraet(ursprung='https://mitte.de') {
  const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'P-256'})
  const {x,y}=publicKey.export({format:'jwk'})
  const id=randomBytes(32)
  let zaehler=0,konto
  const angaben=(art,challenge,w)=>Buffer.from(JSON.stringify({type:w.art??art,challenge,origin:w.ursprung??ursprung,crossOrigin:false}))
  function geraetedaten(domain,w,anhang=Buffer.alloc(0)) {
    const nummer=Buffer.alloc(4)
    nummer.writeUInt32BE(w.zaehler??++zaehler)
    const merkmale=1|(w.ohnePruefung?0:4)|(anhang.length?64:0)
    return Buffer.concat([sha(w.domain??domain),Buffer.from([merkmale]),nummer,anhang])
  }
  const huelle=response=>({id:b64(id),rawId:b64(id),type:'public-key',clientExtensionResults:{},response})
  return {
    id:b64(id),
    einrichten(o,w={}) {
      konto=o.user.id
      const schluessel=isoCBOR.encode(new Map([[1,2],[3,-7],[-1,1],
        [-2,new Uint8Array(Buffer.from(x,'base64url'))],[-3,new Uint8Array(Buffer.from(y,'base64url'))]]))
      const laenge=Buffer.alloc(2)
      laenge.writeUInt16BE(id.length)
      const daten=geraetedaten(o.rp.id,w,Buffer.concat([Buffer.alloc(16),laenge,id,schluessel]))
      const nachweis=isoCBOR.encode(new Map([['fmt',w.format??'none'],['attStmt',new Map()],['authData',new Uint8Array(daten)]]))
      return huelle({clientDataJSON:b64(angaben('webauthn.create',w.challenge??o.challenge,w)),
        attestationObject:b64(nachweis),transports:['internal']})
    },
    verwenden(o,w={}) {
      const daten=geraetedaten(o.rpId,w),client=angaben('webauthn.get',w.challenge??o.challenge,w)
      const signature=sign('sha256',Buffer.concat([daten,sha(client)]),w.schluessel??privateKey)
      return huelle({clientDataJSON:b64(client),authenticatorData:b64(daten),signature:b64(signature),
        ...(w.konto===null?{}:{userHandle:w.konto??konto})})
    }
  }
}
