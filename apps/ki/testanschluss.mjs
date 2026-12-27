// Optionaler Eingang für den zweiten, synthetischen Testnutzer. Nur lokal
// und nur während dieser App-Sitzung. Kein Schlüssel oder Cookie im Client.
import { createServer } from 'node:net'
import { once } from 'node:events'
import { mkdtempDisposable } from 'node:fs/promises'
import { join } from 'node:path'
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { mcpDienst } from '../mcp/dienst.mjs'
import { werkzeuge } from '../api/vorschlaege.mjs'

export async function testanschluss(w) {
  if(process.platform==='win32') throw Error('Der lokale Testanschluss benötigt einen Unix-Socket.')
  const temp=await mkdtempDisposable('/tmp/mitte-mcp-')
  const pfad=join(temp.path,'test.sock')
  const offen=new Set()
  const ablage={lesen:()=>({keks:w.profile[1].cookie,bis:Date.now()+3600000})}
  const neu=mcpDienst({ursprung:w.ort,ablage,erlaubt:new Set(Object.keys(werkzeuge)),
    privat:false,vorschlaege:true,nurLesen:false})
  const server=createServer(socket=>{
    offen.add(socket)
    const mcp=neu()
    socket.on('error',()=>socket.destroy())
    socket.once('close',()=>{offen.delete(socket);void mcp.close()})
    void mcp.connect(new StdioServerTransport(socket,socket)).catch(()=>socket.destroy())
  })
  server.maxConnections=8
  server.listen(pfad)
  try {await once(server,'listening')}
  catch(e) {await temp.remove();throw e}
  return {pfad,async ende(){
    const zu=new Promise(ok=>server.close(ok))
    for(const s of offen) s.destroy()
    await zu
    await temp.remove()
  }}
}
