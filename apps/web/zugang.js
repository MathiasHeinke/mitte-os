// Das eigene Konto kommt aus der Sitzung. Die übrigen Profile sind nur für die Zusammenarbeit sichtbar.
const {profil, teamnamen, mitgliedsort, kontoSeite, angemeldet, zugang, kontenLaden} = (() => {
  let ich
  const stand = {
    angemeldet: null,
    team: personen.map(([kennung, name], i) => ({
      name, mail: `${kennung}@mitte.de`, verwaltung: i === 0, status: 'aktiv'
    })).concat(personen.length?{
      name: 'Anna Beispiel', mail: 'anna@mitte.de', status: 'offen',
      beitrag: 'Ich möchte testen, ob neue Mitglieder den Einstieg bei MITTE finden.'
    }:[]),
  }
  const angemeldet = () => stand.angemeldet !== null
  const {team} = stand
  // Auch bestehende Beispielprofile erhalten einen fiktiven Ort. Ein geleertes Feld bleibt leer.
  const beispielorte = {lea:'Berlin', jonas:'Leipzig', sara:'Köln', david:'Hamburg', paul:'München'}
  for (const [kennung,name] of personen) {
    const person = team.find(p => p.name === name && p.mail === kennung+'@mitte.de')
    if (person) person.ort ??= beispielorte[kennung]
  }
  function kontenLaden(daten,konto=ich,mitglieder=[]) {
    ich=konto
    if (daten.konten && daten.konten!==team) team.splice(0,team.length,...daten.konten)
    if (!daten.konten) team.push(...mitglieder)
    daten.konten=team
    stand.angemeldet=team.findIndex(p=>p.konto===ich.id && p.name===ich.name)
    if (stand.angemeldet<0) throw new Error('Das angemeldete Profil fehlt.')
  }
  const teamnamen = () => team.filter(person => person.status === 'aktiv').map(person => person.name)
  const mitgliedsort = name => team.find(p => p.status === 'aktiv' && p.name === name)?.ort || ''
  function profil() {
    return ich || {name:'Gast',verwaltung:false}
  }
  const taste = (ziel, titel, wert = '', stil = 'sekundaer') =>
    `<button type="button" class="${stil}" data-aktion="konto-${ziel}" data-wert="${wert}">${titel}</button>`
  const punkt = (ziel, bild, titel, wert) => taste(ziel, `${icon(bild)} ${titel}`, wert, 'menuepunkt')
  const weiter = titel => `<button type="submit" class="primaer">${titel}</button>`
  const zurueck = ziel => taste(ziel, 'Zurück')
  const adresse = person => `<strong>${text(person.name)}</strong><br>${text(person.mail)}`
  const ortsfeld = (ort='',fokus=false) => `<label>Ort (optional)<input name="ort" ${fokus?'autofocus':''} autocomplete="off" maxlength="60" placeholder="Stadt oder Region" value="${text(ort)}"></label>`

  function kontoSeite(ziel,wert) {
    if (profil().staging && profil().verwaltung && ['mitglieder','pruefen','freigabe'].includes(ziel)) return verwaltung()
    const seiten={ort:ortBearbeiten,sicherheit,benachrichtigungen,...(profil().verwaltung?{verwaltung,mitglieder,pruefen,freigabe}:{})}
    const nummer=Number(wert || 0)
    if (!Object.hasOwn(seiten,ziel) || !team[nummer]) return sicherheit()
    return seiten[ziel](nummer)
  }
  function ortBearbeiten() {
    const person = team[stand.angemeldet]
    return kontoinhalt('Ort bearbeiten', `
      ${ortsfeld(person.ort,true)}
      <small>Alle Mitglieder können den Ort sehen. Leere das Feld, um ihn zu entfernen.</small>
      <div class="aktionen"><a class="weiter" href="/os/mitglieder">Abbrechen</a>${weiter('Speichern')}</div>`, daten => {
      const aktuell = team[stand.angemeldet]
      if (aktuell?.name !== person.name || aktuell.ort !== person.ort) {
        return hinweis('Der Ort wurde inzwischen geändert. Öffne das Feld erneut.')
      }
      aktuell.ort = daten.get('ort').trim()
      sichern()
      ersetzeSeite('mitglieder')
    })
  }
  function benachrichtigungen() {
    const hinweise=profil().hinweise||[]
    return kontoinhalt('Benachrichtigungen',`
      <p class="leise">${profil().versand?'Bei jedem Ereignis wird sofort eine E-Mail vorbereitet.':'E-Mail-Vorschau · Es werden keine E-Mails verschickt.'}</p>
      <div class="liste">${hinweise.map(h=>`<a class="reihe" href="/os/${text(h.ziel)}">
        ${icon('post',17)}<span class="beschreibung">${text(h.betreff)}</span>
        <small>${abstand(h.zeit)}</small>${icon('rechts',16)}</a>`).join('') || '<p class="leer">Noch keine Benachrichtigungen</p>'}</div>`)
  }
  function sicherheit() {
    if (profil().staging) return kontoinhalt('Mein Konto', `
      <p>${adresse(profil())}</p><p>Zwei-Faktor-Anmeldung aktiv</p>
      <div class="aktionen">${taste('abmelden','Abmelden')}</div>`)
    return kontoinhalt('Mein Konto', `
      <p>${adresse(profil())}</p>
      <p>Du bist in diesem Browser mit deinem lokalen Testkonto angemeldet.</p>
      <p class="leise">Die E-Mail-Adresse wird lokal nicht bestätigt. Eine Zwei-Faktor-Anmeldung ist noch nicht eingerichtet.</p>
      <div class="aktionen">${zurueck('profil')}${taste('abmelden','Abmelden')}</div>`)
  }
  function verwaltung() {
    if (profil().staging) return kontoinhalt('Verwaltung','<a class="weiter" href="/verwaltung">Einladungen und Zugänge verwalten →</a>')
    const anzahl = team.filter(person => person.status === 'offen').length
    return kontoinhalt('Verwaltung', `
      <div class="liste">
        ${punkt('mitglieder', 'team', 'Mitglieder' + (anzahl ? ` · ${anzahl} ${anzahl === 1 ? 'Anfrage' : 'Anfragen'}` : ''))}

      </div>
      <div class="aktionen">${zurueck('profil')}</div>`)
  }
  function mitglieder() {
    const anfragen = team.map((person, i) => person.status === 'offen'
      ? punkt('pruefen', 'person', `${text(person.name)} · Prüfen`, i) : '').join('')
    const aktiv = team.filter(person => ['aktiv', 'freigegeben'].includes(person.status))
    return kontoinhalt('Mitglieder', `
      <h3>Anfragen</h3>
      <div class="liste">${anfragen || '<p class="leise">Keine offenen Anfragen</p>'}</div>
      <h3>Team</h3>
      <div class="liste">${aktiv.map(person => `
        <div class="verteilt eintrag"><span>${text(person.name)}</span><span class="leise">${person.verwaltung ? 'Kernteam' : person.status === 'aktiv' ? 'Mitglied' : 'Freigegeben'}</span></div>`).join('')}</div>
      <div class="aktionen">${zurueck('verwaltung')}</div>`)
  }
  function pruefen(i) {
    const person = team[i]
    if (person.status !== 'offen') return mitglieder()
    return kontoinhalt('Anfrage prüfen', `
      <p>${adresse(person)}</p><p class="zeile">${icon('haken')} E-Mail bestätigt</p>
      <p>„${text(person.beitrag)}“</p>
      <p class="leise">Die Freigabe gilt nur für die Mitarbeit. Eine @mitte.de-Adresse ist dafür weder erforderlich noch automatisch enthalten.</p>
      <div class="aktionen">${zurueck('mitglieder')}${taste('ablehnen', 'Ablehnen', i)}${weiter('Mitarbeit freigeben')}</div>`, () => {
      if (team[i] !== person) return ersetzeSeite('konto/mitglieder')
      person.status = 'freigegeben'
      sichern()
      ersetzeSeite('konto/freigabe/'+i)
    })
  }
  function freigabe(i) {
    if (team[i].status !== 'freigegeben') return mitglieder()
    return kontoinhalt('Mitarbeit freigegeben', `
      <p>Die Beispielanfrage von ${text(team[i].name)} ist freigegeben. Es wurde kein Zugang erstellt.</p>
      <div class="aktionen">${zurueck('mitglieder')}</div>`)
  }
  function ablehnen(i) {
    if (team[i].status !== 'offen') return
    team[i].status = 'abgelehnt'
    sichern()
    ersetzeSeite('konto/mitglieder')
  }
  function zugang(aktion, wert) {
    if (!aktion.startsWith('konto-')) return false
    const ziel=aktion.slice(6)
    if (ziel==='abmelden') abmelden()
    else if (ziel==='profil') navigieren('aufgaben')
    else if (ziel==='ablehnen' && profil().verwaltung && !profil().staging) ablehnen(Number(wert))
    else navigieren('konto/'+ziel+(wert!==''?'/'+wert:''))
    return true
  }
  return {profil, teamnamen, mitgliedsort, kontoSeite, angemeldet, zugang, kontenLaden}
})()
