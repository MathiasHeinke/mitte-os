import { z } from 'zod'
import { befehle, lesend, werkzeuge } from '../api/vorschlaege.mjs'
import { finden, link } from './darstellung.mjs'

// Die Aufgabennummer wird wie bei „lesen“ aufgelöst. Die Freigabe des
// verbundenen Werkzeugs ersetzt nicht die Mitgliedschaft in der Aufgabe.
const angaben={
  liste:['Vorschläge zur Aufgabe','Liest Empfänger, Aufgabenstand und alle geteilten Git-Fassungen. Zuerst aufrufen.'],
  fassung:['Eine Fassung lesen','Zeigt den Text, den Diff gegen den Ausgangsstand und die Rückmeldungen zu genau diesem Commit.'],
  quelle:['Quelltext zum Vorschlag','Liest einen Ausschnitt der freigegebenen MITTE-Oberfläche, ohne Commit den aktuellen Ausgangsstand. Keine lokalen Dateien.'],
  einreichen:['Vorschlag teilen','Erstellt eine echte Git-Fassung. Ohne zweig entsteht ein neuer Vorschlag. Zeige der Person zuerst Inhalt, Änderungen und Empfänger. Erst nach Bestätigung teilen. Kein Merge.'],
  kommentieren:['Fassung kommentieren','Ergänzt eine Rückmeldung zu genau diesem Commit. Zeige Inhalt und Empfänger. Erst nach Bestätigung senden.']
}
export function vorschlagswerkzeuge(werkzeug,v,nurLesen) {
  for(const [name,aktion] of Object.entries(werkzeuge)) {
    const lesen=lesend(aktion)
    if(!lesen && nurLesen) continue
    const [title,description]=angaben[aktion]
    const inputSchema=befehle[aktion].extend({id:z.string().min(1).max(120).describe('Aufgabe, etwa MIT-16')})
    werkzeug(name,{title,description,inputSchema,
      annotations:{readOnlyHint:lesen,destructiveHint:false,idempotentHint:true,openWorldHint:false}
    },async ({id,...felder})=>{
      const {profil,daten}=await v.lesen(true)
      const a=finden(daten,'aufgaben',id)
      const z={id:a.id,aktion,...felder}
      const wert=v.vorschlag?await v.vorschlag(z):
        await (await v.holen('/api/vorschlaege',{method:'POST',profil,
          headers:{'Content-Type':'application/json'},body:JSON.stringify(z)})).json()
      const bezug=wert.commit??felder.commit
      return {...wert,link:link(v.ursprung,'aufgaben',a)+(bezug?'?fassung='+bezug:'')}
    })
  }
}
