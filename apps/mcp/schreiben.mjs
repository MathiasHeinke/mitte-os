import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { kontaktfelder } from '../api/kontakt.mjs'
import { projektstatusGueltig } from '../api/projektstatus.mjs'
import { Hinweis } from './sitzung.mjs'
import { abgeschlossen, beschluss, code, finden, link, person, phasen, schlicht, stand, ungelesen } from './darstellung.mjs'
import { anhaengen, datei } from './dateien.mjs'
import { zugaenge } from './lesen.mjs'

const id=z.string().min(1).describe('id oder genauer Titel')
const text=z.string().max(100000)
const titel=z.string().trim().min(1).max(160)
const dateien=z.array(z.string()).max(20).optional().describe('Vollständige Pfade zu Bildern. Im Text mit ![Beschreibung](datei:1) platzieren, sonst stehen sie am Ende')
const pruefstand=z.string().optional().describe('stand aus lesen. Nötig, wenn Titel oder Text geändert werden')
const symbol=z.enum(['projekte','maske','code','produkt','forschung','vergleich','daten','wolke','buch','diskussion','teams','zugang','finanzen','ort','post','einstellungen'])
const zustaendig=z.string().describe('Name oder „ich“, leer für niemanden')
const kontakthilfe={telefon:'Telefonnummer mit 5 bis 15 Ziffern',kontaktmail:'E-Mail-Adresse für den Kontakt, unabhängig von der Anmeldung',webseite1:'Link zu einer Website',webseite2:'Link zu einer weiteren Website'}
const neu={readOnlyHint:false,destructiveHint:false,idempotentHint:false}
const aendernd={readOnlyHint:false,destructiveHint:true,idempotentHint:false}
const sehen=' Erscheint sofort für alle Mitglieder unter dem Namen der angemeldeten Person.'
const sichtbar=' Ist sofort für alle Mitglieder sichtbar.'

export function schreibwerkzeuge(werkzeug,{v}) {
  // Zeigt den gespeicherten Eintrag so kurz wie möglich.
  const speichern=async(bereich,aendern,bilder)=>{
    const {ergebnis:e,nummern}=await v.schreiben(alles=>{
      const e=aendern(alles)
      return {eintraege:[[sammlung[bereich],e]],ergebnis:e}
    },bilder)
    return {gespeichert:true,...bereich==='aufgaben' && {code:code({nummer:nummern[e.id]??e.nummer})},id:e.id,link:link(v.ursprung,bereich,e)}
  }
  const bezug=(alles,bereich,wert)=>wert?finden(alles.daten,bereich,wert).id:''
  const wer=(alles,wert)=>wert?person(alles,wert):''
  const entscheidung=(alles,wert)=>{
    const f=finden(alles.daten,'diskussionen',wert)
    if (!beschluss(f)) throw new Hinweis('Zu dieser Diskussion gibt es noch keine Entscheidung.')
    return f.id
  }
  const nurLinkdienst=async()=>{
    const {profil}=await v.lesen()
    if (!profil.staging) throw new Hinweis('Der lokale Prototyp kann das nicht.')
    return profil
  }

  werkzeug('aufgabe_erstellen',{title:'Aufgabe erstellen',description:'Legt eine Aufgabe an.'+sehen,annotations:neu,inputSchema:z.object({
    titel,inhalt:text.default(''),projekt:z.string().optional().describe('Titel oder id'),person:zustaendig.optional(),prioritaet:z.enum(['hoch','normal','niedrig']).default('normal'),
    status:z.enum(['offen','arbeit','fertig']).default('offen'),aus_entscheidung:z.string().optional().describe('Entschiedene Diskussion, aus der die Aufgabe folgt'),dateien})},async w=>{
    const {text:inhalt,bilder}=await anhaengen(w.inhalt,w.dateien), eigene=randomUUID()
    return speichern('aufgaben',alles=>({id:eigene,nummer:Math.max(0,...alles.daten.aufgaben.map(a=>a.nummer))+1,titel:w.titel,inhalt,person:wer(alles,w.person),erstelltVon:alles.ich,
      projekt:bezug(alles,'projekte',w.projekt),prioritaet:w.prioritaet,status:w.status,fertig:w.status==='fertig',...w.aus_entscheidung && {frage:entscheidung(alles,w.aus_entscheidung)},kommentare:[]}),bilder)
  })
  werkzeug('aufgabe_bearbeiten',{title:'Aufgabe bearbeiten',description:'Ändert nur die angegebenen Felder einer Aufgabe. Für neuen Titel oder Inhalt vorher lesen und stand mitgeben.'+sichtbar,annotations:aendernd,inputSchema:z.object({
    id:z.string().min(1).describe('„MIT-12“, id oder genauer Titel'),titel:titel.optional(),inhalt:text.optional(),projekt:z.string().optional().describe('Titel oder id, leer für kein Projekt'),person:zustaendig.optional(),
    prioritaet:z.enum(['hoch','normal','niedrig']).optional(),status:z.enum(['offen','arbeit','fertig']).optional(),stand:pruefstand,dateien})},async w=>{
    felder(w,['titel','inhalt','projekt','person','prioritaet','status'])
    if (w.dateien?.length && w.inhalt===undefined) throw new Hinweis('Dateien gehören zum Inhalt. Bitte gib inhalt mit an oder nutze kommentieren.')
    const {text:inhalt,bilder}=await anhaengen(w.inhalt??'',w.dateien)
    return speichern('aufgaben',alles=>{
      const a=finden(alles.daten,'aufgaben',w.id)
      unveraendert(a,w)
      return Object.assign(a,ohneLeere({titel:w.titel,inhalt:w.inhalt===undefined?undefined:inhalt,prioritaet:w.prioritaet,status:w.status,
        projekt:w.projekt===undefined?undefined:bezug(alles,'projekte',w.projekt),person:w.person===undefined?undefined:wer(alles,w.person),fertig:w.status && w.status==='fertig'}))
    },bilder)
  })

  const projekt={ziel:text,symbol,phase:z.enum(phasen).describe('Alles außer „Geplant“ braucht ein Team und eine aktive verantwortliche Person'),
    team:z.string().describe('Name oder id, leer für kein Team'),person:zustaendig}
  const phasePruefen=(alles,p,alt)=>{
    if (!projektstatusGueltig(p,alt,alles.daten)) throw new Hinweis('Dieser Status braucht ein Team und eine aktive verantwortliche Person. Fehlt eines davon, bleibt das Projekt „Geplant“.')
    if (p.team && p.team!==alt?.team && !alles.profil.verwaltung && !alles.daten.teams.find(t=>t.id===p.team).mitglieder.includes(alles.ich)) throw new Hinweis('Du kannst ein Projekt nur einem Team zuordnen, in dem du Mitglied bist.')
    return p
  }
  werkzeug('projekt_erstellen',{title:'Projekt erstellen',description:'Legt ein Projekt an.'+sichtbar,annotations:neu,inputSchema:z.object({titel:titel.max(60),...projekt,ziel:projekt.ziel.describe('Was soll erreicht werden?'),
    symbol:symbol.default('projekte'),phase:projekt.phase.default('Geplant'),team:projekt.team.optional(),person:projekt.person.optional(),aus_entscheidung:z.string().optional().describe('Entschiedene Diskussion, aus der das Projekt folgt')})},async w=>{
    const eigene=randomUUID()
    return speichern('projekte',alles=>phasePruefen(alles,{id:eigene,...w.aus_entscheidung && {frage:entscheidung(alles,w.aus_entscheidung)},titel:w.titel,ziel:w.ziel,symbol:w.symbol,
      phase:phasen.indexOf(w.phase),person:wer(alles,w.person),team:bezug(alles,'teams',w.team)}))
  })
  werkzeug('projekt_bearbeiten',{title:'Projekt bearbeiten',description:'Ändert nur die angegebenen Felder eines Projekts. Für neuen Titel oder neues Ziel vorher lesen und stand mitgeben.'+sichtbar,annotations:aendernd,
    inputSchema:z.object({id,titel:titel.max(60).optional(),...Object.fromEntries(Object.entries(projekt).map(([k,s])=>[k,s.optional()])),stand:pruefstand})},async w=>{
    felder(w,['titel',...Object.keys(projekt)])
    return speichern('projekte',alles=>{
      const p=finden(alles.daten,'projekte',w.id), alt={...p}, {profil,ich,daten}=alles
      const darf=profil.verwaltung || (p.team?daten.teams.find(t=>t.id===p.team)?.mitglieder.includes(ich):!profil.staging || profil.eigeneProjekte?.includes(p.id))
      if (!darf) throw new Hinweis('Dieses Projekt können nur sein Team und die Verwaltung ändern. Ohne Team darf das auch die Person, die es angelegt hat.')
      unveraendert(p,w)
      Object.assign(p,ohneLeere({titel:w.titel,ziel:w.ziel,symbol:w.symbol,phase:w.phase && phasen.indexOf(w.phase),
        person:w.person===undefined?undefined:wer(alles,w.person),team:w.team===undefined?undefined:bezug(alles,'teams',w.team)}))
      if (alt.team && p.team!==alt.team && !profil.verwaltung) throw new Hinweis('Das Team eines Projekts kann nur die Verwaltung wechseln.')
      return phasePruefen(alles,p,alt)
    })
  })

  werkzeug('diskussion_starten',{title:'Diskussion starten',description:'Stellt eine Frage zur Diskussion. Titel und Hintergrund lassen sich danach nicht mehr ändern.'+sehen,annotations:neu,
    inputSchema:z.object({titel:titel.describe('Die Frage'),hintergrund:text.default(''),projekt:z.string().optional().describe('Titel oder id'),dateien})},async w=>{
    const {text:grund,bilder}=await anhaengen(w.hintergrund,w.dateien), eigene=randomUUID(), zeit=Date.now()
    return speichern('diskussionen',alles=>({id:eigene,titel:w.titel,grund,projekt:bezug(alles,'projekte',w.projekt),entwurf:'',person:alles.ich,zeit,beitraege:[],verlauf:[]}),bilder)
  })
  const offene=(alles,wert)=>{
    const f=finden(alles.daten,'diskussionen',wert)
    if (abgeschlossen(f)) throw new Hinweis('Diese Diskussion ist abgeschlossen. Sie muss zuerst wieder geöffnet werden.')
    return f
  }
  werkzeug('beitrag_schreiben',{title:'Beitrag schreiben',description:'Schreibt einen Beitrag in eine offene Diskussion. Löschen lässt er sich nicht, korrigieren nur im Browser.'+sehen,annotations:neu,inputSchema:z.object({id,inhalt:text,dateien})},async w=>{
    const {text:inhalt,bilder}=await anhaengen(w.inhalt,w.dateien), zeit=Date.now()
    gefuellt(inhalt)
    return speichern('diskussionen',alles=>{
      const f=offene(alles,w.id)
      f.beitraege.push({person:alles.ich,inhalt,zeit,anzahl:0,zustimmung:[]})
      f.zeit=zeit
      return f
    },bilder)
  })
  werkzeug('zustimmung_setzen',{title:'Zustimmung setzen',description:'Stimmt einem Beitrag oder dem Ausgangsbeitrag einer offenen Diskussion zu oder nimmt die eigene Zustimmung zurück. Nur wenn die Person das selbst möchte.',annotations:{...neu,idempotentHint:true},
    inputSchema:z.object({id,beitrag:z.number().int().nonnegative().describe('Nummer des Beitrags aus lesen, 0 für den Ausgangsbeitrag'),zustimmen:z.boolean()})},w=>speichern('diskussionen',alles=>{
    const f=offene(alles,w.id), b=w.beitrag?f.beitraege[w.beitrag-1]:f
    if (!b) throw new Hinweis(`Beitrag ${w.beitrag} gibt es nicht. Anzahl der Beiträge: ${f.beitraege.length}.`)
    b.zustimmung=[...(b.zustimmung||[]).filter(n=>n!==alles.ich),...w.zustimmen?[alles.ich]:[]]
    return f
  }))
  werkzeug('diskussion_umschalten',{title:'Diskussion abschließen oder wieder öffnen',description:'Schließt eine Diskussion ohne Entscheidung ab oder öffnet sie wieder. Das dürfen die fragende Person und die Verwaltung.',annotations:{...aendernd,idempotentHint:true},
    inputSchema:z.object({id,abgeschlossen:z.boolean()})},w=>speichern('diskussionen',alles=>{
    const f=finden(alles.daten,'diskussionen',w.id), {ich,profil}=alles
    if (beschluss(f)) throw new Hinweis('Hier gibt es schon eine Entscheidung. Nutze entscheidung_aufheben, um neu zu diskutieren.')
    if (f.person!==ich && !profil.verwaltung) throw new Hinweis('Das können nur die fragende Person und die Verwaltung.')
    if (abgeschlossen(f)===w.abgeschlossen) throw new Hinweis(`Die Diskussion ist schon ${w.abgeschlossen?'abgeschlossen':'offen'}.`)
    f.zeit=Date.now()
    f.verlauf.push({person:ich,zeit:f.zeit,abgeschlossen:w.abgeschlossen})
    return f
  }))
  werkzeug('entscheidung_festhalten',{title:'Entscheidung festhalten',description:'Hält eine von Menschen getroffene Entscheidung fest und schließt die Diskussion. Nur Verwaltung. Ergebnis und Begründung stammen von der Person, nie aus eigener Abwägung des Agenten.'+sehen,annotations:aendernd,
    inputSchema:z.object({id,ergebnis:z.string().trim().min(1).max(500),begruendung:text.trim().min(1)})},w=>speichern('diskussionen',alles=>{
    const f=finden(alles.daten,'diskussionen',w.id)
    if (!alles.profil.verwaltung) throw new Hinweis('Entscheidungen kann nur die Verwaltung festhalten.')
    if (beschluss(f)) throw new Hinweis('Hier gibt es schon eine Entscheidung: '+beschluss(f).ergebnis)
    f.zeit=Date.now()
    f.verlauf.push({person:alles.ich,zeit:f.zeit,ergebnis:w.ergebnis,grund:w.begruendung})
    return f
  }))
  werkzeug('entscheidung_aufheben',{title:'Entscheidung neu diskutieren',description:'Öffnet eine entschiedene Diskussion wieder. Die frühere Entscheidung bleibt im Verlauf. Nur Verwaltung und nur auf ausdrücklichen Wunsch.',annotations:aendernd,
    inputSchema:z.object({id})},w=>speichern('diskussionen',alles=>{
    const f=finden(alles.daten,'diskussionen',w.id)
    if (!alles.profil.verwaltung) throw new Hinweis('Das kann nur die Verwaltung.')
    if (!beschluss(f)) throw new Hinweis('Zu dieser Diskussion gibt es keine Entscheidung.')
    f.zeit=Date.now()
    f.verlauf.push({person:alles.ich,zeit:f.zeit})
    return f
  }))

  werkzeug('artikel_erstellen',{title:'Artikel erstellen',description:'Legt einen Artikel in der Dokumentation an. Der Text ist Markdown.'+sehen,annotations:neu,inputSchema:z.object({titel,inhalt:text,dateien})},async w=>{
    const {text:inhalt,bilder}=await anhaengen(w.inhalt,w.dateien), eigene=randomUUID(), fassung=randomUUID(), zeit=Date.now()
    gefuellt(inhalt)
    return speichern('artikel',alles=>({id:eigene,fassungen:[{id:fassung,titel:w.titel,inhalt,person:alles.ich,zeit}],kommentare:[]}),bilder)
  })
  werkzeug('artikel_bearbeiten',{title:'Artikel bearbeiten',description:'Speichert eine neue Fassung eines Artikels. Ältere Fassungen bleiben erhalten. Vorher lesen und stand mitgeben. Für kleine Änderungen ersetzungen statt inhalt nutzen.'+sehen,annotations:aendernd,
    inputSchema:z.object({id,stand:z.string().describe('stand aus lesen'),titel:titel.optional(),inhalt:text.optional().describe('Vollständiger neuer Text'),
      ersetzungen:z.array(z.object({alt:z.string().min(1),neu:z.string()})).min(1).max(50).optional().describe('alt muss genau einmal vorkommen'),dateien})},async w=>{
    felder(w,['titel','inhalt','ersetzungen'])
    if (w.inhalt!==undefined && w.ersetzungen) throw new Hinweis('Bitte nur inhalt oder ersetzungen angeben.')
    const {bilder,text:ergaenzt}=await anhaengen(w.inhalt??w.ersetzungen?.map(e=>e.neu).join('\u0000')??'',w.dateien), fassung=randomUUID(), zeit=Date.now()
    const neue=w.ersetzungen && ergaenzt.split('\u0000')
    if (w.dateien?.length && w.inhalt===undefined && !w.ersetzungen) throw new Hinweis('Dateien gehören zum Text. Bitte gib inhalt oder ersetzungen mit an.')
    return speichern('artikel',alles=>{
      const d=finden(alles.daten,'artikel',w.id), bisher=d.fassungen.at(-1)
      unveraendert(d,w,true)
      const inhalt=w.ersetzungen?w.ersetzungen.reduce((t,{alt},i)=>{
        if (t.split(alt).length!==2) throw new Hinweis(`„${alt.slice(0,80)}“ kommt ${t.split(alt).length-1}-mal vor, muss aber genau einmal vorkommen.`)
        return t.replace(alt,()=>neue[i])
      },bisher.inhalt):w.inhalt===undefined?bisher.inhalt:ergaenzt
      gefuellt(inhalt)
      if (inhalt===bisher.inhalt && (w.titel??bisher.titel)===bisher.titel) throw new Hinweis('Der Artikel hat bereits diesen Inhalt.')
      d.fassungen.push({id:fassung,titel:w.titel??bisher.titel,inhalt,person:alles.ich,zeit})
      return d
    },bilder)
  })

  werkzeug('kommentieren',{title:'Kommentieren',description:'Kommentiert eine Aufgabe, einen Artikel oder Feedback. Für Diskussionen beitrag_schreiben nutzen. Videos sind nur bei Feedback möglich. Löschen lässt sich ein Kommentar nicht, korrigieren nur im Browser.'+sehen,annotations:neu,
    inputSchema:z.object({bereich:z.enum(['aufgaben','artikel','feedback']),id,inhalt:text,dateien})},async w=>{
    const {text:inhalt,bilder}=await anhaengen(w.inhalt,w.dateien,w.bereich==='feedback'), zeit=Date.now()
    gefuellt(inhalt)
    return speichern(w.bereich,alles=>{
      const e=finden(alles.daten,w.bereich,w.id)
      ;(e.kommentare??=[]).push({person:alles.ich,inhalt,zeit})
      return e
    },bilder)
  })

  const teamname=titel.max(48)
  const mitglieder=(alles,namen)=>[...new Set(namen.map(n=>person(alles,n)))]
  const freierName=(alles,name,eigene)=>{
    if (alles.daten.teams.some(t=>t.id!==eigene && schlicht(t.name)===schlicht(name))) throw new Hinweis('Ein Team mit diesem Namen gibt es schon.')
  }
  werkzeug('team_erstellen',{title:'Team erstellen',description:'Legt ein Team an. Die angemeldete Person muss unter mitglieder stehen, außer die Verwaltung legt das Team für andere an.'+sichtbar,annotations:neu,
    inputSchema:z.object({name:teamname,mitglieder:z.array(z.string()).min(1).describe('Namen, „ich“ für die eigene Person')})},w=>{
    const eigene=randomUUID()
    return speichern('teams',alles=>{
      freierName(alles,w.name,eigene)
      const namen=mitglieder(alles,w.mitglieder)
      if (!namen.includes(alles.ich) && !alles.profil.verwaltung) throw new Hinweis('Du musst selbst zum Team gehören. Ergänze „ich“.')
      return {id:eigene,name:w.name,mitglieder:namen}
    })
  })
  werkzeug('team_bearbeiten',{title:'Team bearbeiten',description:'Benennt ein Team um, nimmt Mitglieder auf oder entfernt sie. Das dürfen Mitglieder des Teams und die Verwaltung.'+sichtbar,annotations:aendernd,
    inputSchema:z.object({id,name:teamname.optional(),aufnehmen:z.array(z.string()).optional(),entfernen:z.array(z.string()).optional()})},w=>{
    felder(w,['name','aufnehmen','entfernen'])
    return speichern('teams',alles=>{
      const t=finden(alles.daten,'teams',w.id)
      if (!alles.profil.verwaltung && !t.mitglieder.includes(alles.ich)) throw new Hinweis('Dieses Team können nur seine Mitglieder und die Verwaltung ändern.')
      if (w.name) freierName(alles,w.name,t.id)
      const weg=mitglieder(alles,w.entfernen||[])
      const namen=[...new Set([...t.mitglieder,...mitglieder(alles,w.aufnehmen||[])])].filter(n=>!weg.includes(n))
      if (!namen.length) throw new Hinweis('Ein Team braucht mindestens ein Mitglied.')
      return Object.assign(t,{name:w.name??t.name,mitglieder:namen})
    })
  })

  werkzeug('feedback_erstellen',{title:'Feedback geben',description:'Meldet einen Fehler in MITTE OS oder schlägt eine Verbesserung vor. Bilder und Videos sind möglich.'+sehen,annotations:neu,
    inputSchema:z.object({art:z.enum(['fehler','wunsch']),titel,inhalt:text,dateien})},async w=>{
    const {text:inhalt,bilder}=await anhaengen(w.inhalt,w.dateien,true), eigene=randomUUID(), zeit=Date.now()
    gefuellt(inhalt)
    return speichern('feedback',alles=>({id:eigene,titel:w.titel,person:alles.ich,zeit,art:w.art,inhalt,erledigt:false,kommentare:[]}),bilder)
  })
  werkzeug('feedback_abschliessen',{title:'Feedback abschließen oder wieder öffnen',description:'Markiert Feedback als erledigt oder wieder als offen. Das dürfen die meldende Person und die Verwaltung.',annotations:{...aendernd,idempotentHint:true},
    inputSchema:z.object({id,erledigt:z.boolean()})},w=>speichern('feedback',alles=>{
    const f=finden(alles.daten,'feedback',w.id)
    if (f.person!==alles.ich && !alles.profil.verwaltung) throw new Hinweis('Das können nur die meldende Person und die Verwaltung.')
    return Object.assign(f,{erledigt:w.erledigt})
  }))

  werkzeug('nachricht_senden',{title:'Nachricht senden',description:'Sendet eine private Nachricht an ein einzelnes Mitglied im Namen der angemeldeten Person. Sie lässt sich nicht zurückholen.',annotations:neu,
    inputSchema:z.object({an:z.string().min(1).describe('Name des Mitglieds'),inhalt:text,dateien})},async w=>{
    const {text:inhalt,bilder}=await anhaengen(w.inhalt,w.dateien), eigene=randomUUID(), zeit=Date.now()
    gefuellt(inhalt)
    const {ergebnis:an}=await v.schreiben(alles=>{
      const an=person(alles,w.an)
      if (an===alles.ich) throw new Hinweis('Du kannst dir nicht selbst schreiben.')
      return {eintraege:[['nachrichten',{id:eigene,von:alles.ich,an,inhalt,zeit,gelesen:[]}]],ergebnis:an}
    },bilder)
    return {gesendet:true,an,link:v.ursprung+'/os/nachrichten/mitglied-'+encodeURIComponent(an)}
  })
  werkzeug('nachrichten_gelesen',{title:'Nachrichten als gelesen markieren',description:'Markiert die Direktnachrichten eines Mitglieds als gelesen. Gruppengespräche werden erst im Browser als gelesen markiert.',annotations:{...neu,idempotentHint:true},inputSchema:z.object({von:z.string().min(1)})},async w=>{
    const {ergebnis}=await v.schreiben(alles=>{
      const von=person(alles,w.von), alle=ungelesen(alles).filter(n=>n.von===von), jetzt=alle.slice(0,100)
      for (const n of jetzt) n.gelesen=[alles.ich]
      return {eintraege:jetzt.map(n=>['nachrichten',n]),ergebnis:{markiert:jetzt.length,weiterhin_ungelesen:alle.length-jetzt.length}}
    })
    return ergebnis
  })

  werkzeug('profil_bearbeiten',{title:'Eigenes Profil bearbeiten',description:'Ändert Ort, Beitrag, Foto oder Kontaktangaben im eigenen Profil. Ein leerer Text entfernt eine Kontaktangabe. Alle Mitglieder sehen diese Angaben. Kontaktangaben nur eintragen, wenn die Person sie selbst genannt hat.',annotations:{...aendernd,idempotentHint:true},
    inputSchema:z.object({ort:z.string().trim().min(1).max(60).optional(),beitrag:z.string().max(300).optional().describe('Wo möchte die Person unterstützen?'),foto:z.string().optional().describe('Vollständiger Pfad zu JPEG, PNG oder WebP'),
      ...Object.fromEntries(kontaktfelder.map(feld=>[feld,z.string().max(2048).optional().describe(kontakthilfe[feld] || 'Profilname oder Link zum Profil')]))})},async w=>{
    felder(w,['ort','beitrag','foto',...kontaktfelder])
    const {daten,profil,ich}=await v.lesen(true), k=daten.konten.find(k=>k.name===ich)||{}, formular=new FormData()
    // Der Dienst vergleicht die alten Werte und schützt so Änderungen aus einem anderen Fenster.
    if (w.ort!==undefined) { formular.set('ort',w.ort); formular.set('alterOrt',k.ort||'') }
    if (w.beitrag!==undefined) { formular.set('beitrag',w.beitrag); formular.set('alterBeitrag',k.beitrag||'') }
    for (const feld of kontaktfelder) if (w[feld]!==undefined) {
      formular.set(feld,w[feld])
      formular.set('bisher-'+feld,k.kontakt?.[feld]||'')
    }
    if (w.foto) {
      const {format,inhalt}=await datei(w.foto,['image/jpeg','image/png','image/webp'])
      formular.set('foto',new Blob([inhalt],{type:format}),'profilbild')
      formular.set('altesFoto',k.foto||'')
    }
    const {ort,beitrag,kontakt}=await (await v.holen('/api/profil',{method:'PUT',profil,body:formular})).json()
    v.vergessen()
    return {gespeichert:true,ort,beitrag,kontakt,foto_geaendert:!!w.foto}
  })
  werkzeug('mailvorschau_setzen',{title:'Vorschau in E-Mails einstellen',description:'Legt fest, ob Hinweise per E-Mail einen Auszug des Inhalts zeigen.',annotations:{...aendernd,idempotentHint:true},inputSchema:z.object({aktiv:z.boolean()})},async({aktiv})=>{
    const profil=await nurLinkdienst()
    await v.holen('/api/mailvorschau',{method:'PUT',profil,body:JSON.stringify({aktiv}),headers:{'Content-Type':'application/json'}})
    v.vergessen()
    return {mailvorschau:aktiv}
  })

  const mail=z.email().max(254)
  werkzeug('einladung_senden',{title:'Per E-Mail einladen',description:'Sendet sofort eine Einladung per E-Mail im Namen der angemeldeten Person. Nur an eine Adresse, die die Person selbst genannt hat.',annotations:{...aendernd,openWorldHint:true},inputSchema:z.object({mail})},async w=>{
    const profil=await nurLinkdienst()
    await v.holen('/api/einladung',{method:'POST',profil,body:new URLSearchParams({mail:w.mail})})
    return {angenommen:true,mail:w.mail,hinweis:'Aus Datenschutzgründen verrät MITTE OS nicht, ob die Adresse schon bekannt war.'}
  })
  werkzeug('einladungslink_abrufen',{title:'Einladungslink abrufen',description:'Zeigt den persönlichen Einladungslink und die Personen, die darüber beigetreten sind. Beim ersten Abruf entsteht der Link. Wer ihn kennt, kann sich registrieren. Deshalb nicht veröffentlichen.',annotations:{...neu,idempotentHint:true},inputSchema:z.object({})},async()=>
    (await v.holen('/api/einladungslink',{method:'POST',profil:await nurLinkdienst(),body:new URLSearchParams()})).json())
  werkzeug('einladungslink_ersetzen',{title:'Einladungslink ersetzen',description:'Ersetzt den persönlichen Einladungslink. Der alte Link und darüber begonnene Registrierungen werden sofort ungültig.',annotations:aendernd,
    inputSchema:z.object({link:z.string().regex(/#[\w-]{32}$/).describe('Der bisherige Link aus einladungslink_abrufen')})},async w=>
    (await v.holen('/api/einladungslink',{method:'POST',profil:await nurLinkdienst(),body:new URLSearchParams({ersetzen:w.link.split('#')[1]})})).json())
  werkzeug('zugang_aendern',{title:'Zugang ändern',description:'Nur Verwaltung: gibt eine E-Mail-Adresse frei (ohne eine E-Mail zu senden), sperrt ein Konto oder aktiviert es wieder. Sperren beendet den Zugang sofort.',annotations:aendernd,
    inputSchema:z.object({mail,aktion:z.enum(['freigeben','sperren','aktivieren'])})},async w=>{
    const passend=async()=>(await zugaenge(v)).filter(k=>schlicht(k.mail)===schlicht(w.mail)), [konto,...weitere]=await passend()
    if (weitere.length) throw new Hinweis('Diese Adresse lässt sich nicht eindeutig zuordnen. Bitte nutze die Verwaltung im Browser: '+v.ursprung+'/verwaltung')
    if (w.aktion==='freigeben') {
      if (konto) throw new Hinweis('Diese Adresse ist schon freigegeben.')
    } else {
      if (!konto) throw new Hinweis('Diese Adresse hat keinen Zugang.')
      if (!konto.id) throw new Hinweis('Den eigenen Zugang kannst du nicht ändern.')
      if (konto.gesperrt===(w.aktion==='sperren')) throw new Hinweis(`Der Zugang ist schon ${konto.gesperrt?'gesperrt':'aktiv'}.`)
    }
    await v.holen('/verwaltung',{method:'POST',body:new URLSearchParams(w.aktion==='freigeben'?{aktion:'einladen',mail:w.mail}:{aktion:w.aktion,id:konto.id})})
    v.vergessen()
    const [danach]=await passend()
    if (!danach || danach.gesperrt!==(w.aktion==='sperren')) throw new Hinweis('MITTE OS hat die Änderung nicht übernommen. Bitte prüfe die Verwaltung im Browser.')
    return {zugang:danach}
  })
}

const sammlung={aufgaben:'aufgaben',projekte:'projekte',diskussionen:'fragen',artikel:'dokumente',teams:'teams',feedback:'feedback'}
const ohneLeere=o=>Object.fromEntries(Object.entries(o).filter(([,w])=>w!==undefined))
function felder(w,namen) {
  if (namen.every(n=>w[n]===undefined)) throw new Hinweis(`Bitte gib mindestens ein Feld an: ${namen.join(', ')}.`)
}
function gefuellt(inhalt) {
  if (!inhalt.trim()) throw new Hinweis('Der Text ist leer.')
}
// Niemand soll einen Text überschreiben, den die Person oder der Agent nicht gesehen hat.
function unveraendert(e,w,immer=false) {
  if (!immer && w.titel===undefined && w.inhalt===undefined && w.ziel===undefined) return
  if (!w.stand) throw new Hinweis('Bitte lies den Eintrag zuerst und gib seinen stand mit.')
  if (w.stand!==stand(e)) throw new Hinweis('Titel oder Text wurden inzwischen geändert. Bitte lies den Eintrag neu und übernimm deine Änderung in die aktuelle Fassung.')
}
