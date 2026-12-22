import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { lokalerDienst } from './dienst.mjs'

const ordner = new URL('../../daten/', import.meta.url)
mkdirSync(ordner, { recursive: true, mode: 0o700 })
const dienst = lokalerDienst(fileURLToPath(new URL('mitte.sqlite', ordner)),process.env.MITTE_WEBSITE)
dienst.listen(4322, '127.0.0.1', () => {
  console.log('MITTE OS läuft unter http://127.0.0.1:4322/')
})
