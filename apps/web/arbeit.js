// Eingänge, Navigation und projektübergreifende Ansichten von MITTE OS.
function vorbereiten() {
  gemeinsam.initialisieren()
  for (const p of projekte) {
    p.team ??= ({agenten:'technik',werkstatt:'produkt',zugang:'technik',finanzen:'forschung'})[p.id] || ''
  }
  if (!daten.fassung) {
    const ergaenzungen = [
      ['agenten','Quellen für den Modellvergleich prüfen',sara,'arbeit','hoch'],
      ['agenten','Abbruch bei Erreichen des Budgets testen',jonas,'offen','hoch'],
      ['agenten','Testfälle für widersprüchliche Antworten sammeln',paul,'fertig','normal'],
      ['werkstatt','Projektansicht für kleine Bildschirme gestalten',lea,'arbeit','hoch'],
      ['werkstatt','Zuständigkeiten im Team anzeigen',jonas,'fertig','normal'],
      ['werkstatt','Diskussionen mit Entscheidungen verknüpfen',jonas,'fertig','normal'],
      ['zugang','Ablauf bei Geräteverlust prüfen',david,'offen','normal'],
      ['finanzen','Monatliche Kosten der Infrastruktur schätzen',paul,'offen','niedrig']
    ]
    for (const [projekt,titel,person,status,prioritaet] of ergaenzungen) {
      aufgaben.push({id:neuId(),projekt,titel,person,status,prioritaet,fertig:status==='fertig'})
    }
    daten.fassung = 1
  }
  aufgaben.forEach((a,i)=>{
    a.nummer ??= i+1
    a.status ??= a.fertig?'fertig':'offen'
    a.prioritaet ??= 'normal'
    a.fertig = a.status==='fertig'
    a.kommentare ??= []
  })
  dokumentation.initialisieren()
}

const bereiche = {
  projekte:['Projekte','projekte'], aufgaben:['Aufgaben','aufgaben'],
  fragen:['Diskussionen','diskussion'], entscheidungen:['Entscheidungen','entscheidung'], nachrichten:['Nachrichten','post'], wissen:['Dokumentation','buch'],
  mitglieder:['Mitglieder','team'], feedback:['Feedback','chat'], teams:['Teams','teams']
}
const kuerzel = a=>'MIT-'+String(a.nummer).padStart(2,'0')
const teamVon = p=>daten.teams.find(t=>t.id===p?.team)
const phasentitel = ['In Arbeit','Als Nächstes','Später','Abgeschlossen','Geplant']
const geplant = 4
// Planungen ohne Priorisierung bleiben vor den abgeschlossenen Projekten sichtbar.
const reihenfolge = [0,1,2,geplant,3]
const sortierteProjekte = ()=>[...projekte].sort((a,b)=>reihenfolge.indexOf(a.phase)-reihenfolge.indexOf(b.phase))
function standSymbol(i) {
  return `<span class="zustand z${i}">${icon(i===3?'fertig':'kreis',15)}</span>`
}
function projektliste() {
  const reihe = sortierteProjekte()
  return `<section class="projekte">
     <div class="spalten"> <span>Projekt</span><span>Status</span><span>Team</span><span>Verantwortlich</span><span>Fortschritt</span> </div>
     ${reihe.map(p=>{
       const liste=aufgaben.filter(a=>a.projekt===p.id)
       const fertig=liste.filter(a=>a.fertig).length
       const anteil=liste.length?Math.round(fertig/liste.length*100):0
       return `<a class="spalten" href="/os/projekt/${p.id}?aus=projekte">
         <span>${zeichen(p)}<strong class="kurz">${text(p.titel)}</strong></span>
         <span>${standSymbol(p.phase)}${phasentitel[p.phase]}</span>
         <span>${text(teamVon(p)?.name||'Noch offen')}</span>
         <span>${p.person?bild(p.person):''}${text(p.person||'Noch offen')}</span>
         <span class="fortschritt" title="${fertig} von ${liste.length} Aufgaben erledigt"><progress aria-hidden="true" value="${anteil}" max="100"></progress>${liste.length?anteil+' %':'–'}</span>
       </a>`
     }).join('')}
   </section>`
}
function projektuebersicht() {
  return kopf('Projekte',knopf('projekt',icon('plus',16)+' Neues Projekt','','primaer'))+projektliste()
}
const aufgabenStatus={offen:'Offen',arbeit:'In Arbeit',fertig:'Erledigt'}
const statusRang={arbeit:0,offen:1,fertig:2}
const prioritaeten={hoch:'Hoch',normal:'Normal',niedrig:'Niedrig'}
function aufgabenliste(liste) {
  const sortiert=[...liste].sort((a,b)=>statusRang[a.status]-statusRang[b.status])
  const naechster = {offen:'In Arbeit',arbeit:'Erledigt',fertig:'Offen'}
  const beschriftung = a=>`${aufgabenStatus[a.status]} · Auf „${naechster[a.status]}“ setzen`
  return `<div class="liste vorgaenge">${sortiert.map(a=>`<div class="vorgang">
    <button class="symbol" data-aktion="fertig" data-wert="${a.id}" data-fertig="${a.fertig}" data-hilfe="${beschriftung(a)}" aria-label="${beschriftung(a)} · ${text(a.titel)}">${standSymbol({offen:1,arbeit:0,fertig:3}[a.status])}</button>
    <a href="/os/${ausListe('aufgabe/'+a.id)}">
      <span class="nummer">${kuerzel(a)}</span><strong>${text(a.titel)}</strong>
      <span class="zuordnung">${seite==='projekt'?aufgabenStatus[a.status]:a.projekt?projektname(a.projekt):'Ohne Projekt'}</span>
      <span title="Priorität ${prioritaeten[a.prioritaet]}" class="prioritaet ${a.prioritaet}">${icon(a.prioritaet==='hoch'?'dringend':a.prioritaet,17)}</span>
      <span title="${text(a.person||'Nicht zugewiesen')}">${a.person?bild(a.person):`<span class="person frei" aria-label="Nicht zugewiesen">${icon('person',14)}</span>`}</span>
    </a></div>`).join('') || '<p class="leer">Keine Aufgaben in dieser Ansicht.</p>'}</div>`
}
const aufgabenfilter = {alle:'Alle',meine:'Meine Aufgaben',offen:'Offen',arbeit:'In Arbeit',fertig:'Erledigt'}
function meineAufgaben() {
  const name=profil().name
  return aufgaben.filter(a=>a.person===name && a.status!=='fertig')
}
function aufgabenHinweis(anzahl) {
  return anzahl===1?'1 unerledigte Aufgabe für dich':anzahl+' unerledigte Aufgaben für dich'
}
const startMarke=()=>'mitte.einstieg.v1.'+profil().id
let einstiegErledigt=false
function willkommensbereich() {
  if (id || einstiegErledigt) return ''
  try { if (localStorage.getItem(startMarke())) return '' } catch {}
  const name=text(profil().name.split(' ')[0])
  return `<section class="einstieg" aria-labelledby="willkommen">
    <div class="verteilt"><h2 id="willkommen">Willkommen bei MITTE, ${name}.</h2>
      <button type="button" class="weiter" data-aktion="einstieg-fertig">Ausblenden</button></div>
    <p>Was ist dir noch unklar? Lies einen Projektentwurf und stell uns dazu eine Frage. Das ist ein guter erster Beitrag.</p>
    <div class="startlinks"><a href="/os/projekte">Projekte ansehen</a><a href="/os/fragen">Mitdiskutieren</a><a href="/os/konto/sicherheit">Profil ergänzen</a></div>
    <p class="leise">Projekte, Diskussionen, Dokumente und Feedback sind für alle Mitglieder sichtbar. Für eine persönliche Nachricht wähle unter <a href="/os/mitglieder">Mitglieder</a> eine Person aus.</p>
  </section>`
}
function einstiegSchliessen() {
  einstiegErledigt=true
  try { localStorage.setItem(startMarke(),'1') } catch {}
  document.querySelector('.einstieg')?.remove()
  document.querySelector('.reiter a[aria-current]')?.focus()
}

function aufgabenSeite() {
  const meine=meineAufgaben()
  const aktiv=id || 'alle'
  const liste=aktiv==='meine'?meine:aktiv==='alle'?aufgaben:aufgaben.filter(a=>a.status===aktiv)
  const reiter=Object.entries(aufgabenfilter).map(([ziel,titel])=>{
    const aktuell=aktiv===ziel?'aria-current="page"':''
    if (ziel==='meine' && meine.length>0) {
      return `<a href="/os/aufgaben/meine" ${aktuell} aria-label="${titel}" aria-description="${aufgabenHinweis(meine.length)}">${titel}<span class="zahl aufgaben">${meine.length}</span></a>`
    }
    return `<a href="/os/aufgaben/${ziel}" ${aktuell}>${titel}</a>`
  })
  return kopf('Aufgaben',knopf('aufgabe',icon('plus',16)+' Neue Aufgabe','','primaer'))+
    willkommensbereich()+`<div class="reiter">${reiter.join('')}</div>`+aufgabenliste(liste)
}

function aufgabenseite() {
  if (id==='neu' || reiter==='bearbeiten') return aufgabenEditor()
  const a=aufgaben.find(a=>a.id===id)
  const ursprung=findeFrage(a.frage)
  const autor=a.erstelltVon
    ? `<div class="autor">${bild(a.erstelltVon)}<span>Erstellt von <strong>${text(a.erstelltVon)}</strong></span></div>`
    : ''
  return kopf(text(a.titel),taste('aufgabe','stift','Aufgabe bearbeiten',a.id))+
    autor+
    `<div class="metadaten eigenschaften">${aufgabenFelder(a)}</div>
    ${a.inhalt?beitraege.lesen(a.inhalt):knopf('aufgabe','Beschreibung hinzufügen',a.id,'weiter')}
    ${ursprung?`<a class="weiter ursprung" href="/os/${beschluss(ursprung)?'entscheidung':'frage'}/${ursprung.id}">Zur Begründung ${icon('rechts',16)}</a>`:''}
    ${diskussionsverlauf(a.kommentare)}`
}

const handbuch = [
  ['aufgaben','Aufgaben erstellen und kommentieren','aufgaben',
    'Wähle „Neue Aufgabe“ und gib der Aufgabe einen Titel. Eine kurze Beschreibung hilft anderen, das Ziel zu verstehen. Ein Projekt ist optional. „Meine Aufgaben“ zeigt und zählt deine offenen Aufgaben und die Aufgaben, die du gerade bearbeitest. Erledigte Aufgaben findest du unter „Erledigt“.',
    'Das Symbol vor einer Aufgabe zeigt ihren Status. Ein Klick wechselt von „Offen“ zu „In Arbeit“, dann zu „Erledigt“ und wieder zu „Offen“. In der Aufgabe kannst du jederzeit Projekt, Priorität und Zuständigkeit ändern.','/os/aufgaben','Zu den Aufgaben'],
  ['schreiben','Texte formatieren und Bilder einfügen','stift',
    'In Artikeln, Aufgaben und Beiträgen kannst du Text mit Markdown formatieren. Mit `**wichtig**` schreibst du **wichtig**, mit `*Hinweis*` schreibst du *Hinweis*. Eine Zeile mit `- ` beginnt eine Liste. Eine Leerzeile trennt zwei Absätze.\n\nMit `@` verweist du auf ein Mitglied oder eine Seite. Tippe einen Teil des Namens oder Titels und wähle den Eintrag aus. Nach dem Senden erscheint er als Link. Erwähnte Mitglieder werden benachrichtigt.',
    'Bei einem Kommentar oder einer Nachricht fügst du mit dem Plus ein Bild hinzu. „Aa“ öffnet die Formatierung und die Vorschau. In Artikeln und Beschreibungen gibt es dafür eine Werkzeugleiste. Du kannst eine Bilddatei auch ins Textfeld ziehen. Den Text zwischen den eckigen Klammern kannst du durch eine Bildbeschreibung ersetzen. Die Eingabetaste beginnt eine neue Zeile. Mit ⌘ und Eingabe oder Strg und Eingabe sendest du einen Kommentar.','/os/wissen/neu','Artikel erstellen'],
  ['projekte','Projekt und Aufgabe','projekte',
    'Klicke neben „Projekte“ auf das Plus. Gib einen Namen ein und bestätige mit der Eingabetaste. Das Ziel kannst du später ergänzen. Im Projekt siehst du, welches Team und welche Person zuständig sind. „In Arbeit“, „Als Nächstes“ und „Später“ zeigen die Reihenfolge. Der Fortschritt berechnet sich aus dem Anteil erledigter Aufgaben.',
    'Wählst du in einem Projekt „Neue Aufgabe“, ist dieses Projekt vorausgewählt. Du kannst die Zuordnung vor oder nach dem Erstellen ändern.','/os/projekte','Zu den Projekten'],
  ['fragen','Von der Frage zur Entscheidung','diskussion',
    'Wähle „Allgemein“, wenn deine Frage mehrere Projekte betrifft. Sobald die Frage geklärt ist, kannst du sie abschließen. Unter „Abgeschlossen“ findest du die Beiträge und kannst die Diskussion bei Bedarf wieder öffnen.',
    'Ein Abschluss allein ist noch kein Beschluss. Die Verwaltung kann mit „Entscheidung festhalten“ das Ergebnis und die Begründung dokumentieren. Unter „Entscheidungen“ lässt sich daraus eine Aufgabe oder ein Projekt anlegen. Öffnet die Verwaltung die Frage wieder, bleibt die frühere Entscheidung im Verlauf erhalten.','/os/fragen','Zu den Diskussionen'],
  ['teams','Teams, Nachrichten und Zugang','team',
    'Unter „Mitglieder“ kannst du einer Person direkt schreiben. Ein Klick auf den Namen öffnet das Profil. Dein eigenes bearbeitest du mit dem Stift in deiner Zeile oder unter „Mein Konto“. Dort kannst du auch Links und Kontaktdaten ergänzen. Ein Team bündelt Mitglieder und Projekte. Wer dazugehört, kann seine Zusammensetzung bearbeiten.',
    'Im Profil unten links siehst du dein Konto und kannst dich abmelden. Alle Mitglieder sehen die gemeinsamen Inhalte, auch frühere Dokumentfassungen und Feedback mit Anhängen. Persönliche Nachrichten sehen nur die Beteiligten.','/os/teams','Zu den Teams']
]
