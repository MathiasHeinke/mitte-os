import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

// Die App und der Mailkopf verwenden dieselbe Vorlage. Einmal als transparentes
// PNG rendern, damit auch Mailprogramme ohne SVG-Unterstützung den Verlauf zeigen.
const vorlage=await readFile(new URL('../desktop/medien/Wortmarke.svg',import.meta.url))
export const wortmarke=await sharp(vorlage).png({compressionLevel:9,adaptiveFiltering:true}).toBuffer()
export const vorschauquelle='data:image/png;base64,'+wortmarke.toString('base64')
