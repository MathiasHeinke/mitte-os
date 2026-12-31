// Nur für die erste Einrichtung der getrennten lokalen Projektprobe.
export function projektprobe(daten) {
  const [projekt]=daten.projekte
  const [aufgabe]=daten.aufgaben
  const person=aufgabe.erstelltVon
  const zweite=daten.konten.find(k=>k.name!==person).name
  const jetzt=Date.now()
  projekt.team='produkt'
  projekt.titel='MITTE OS · Lokal'
  projekt.ziel='Öffne eine Frage und wähle unter einem Beitrag „Unterchat“. Alle Änderungen bleiben in dieser Testversion.'
  daten.teams.push({id:projekt.team,name:'Produkt & Entwicklung',mitglieder:[person,zweite]})
  function frage(id,abschnitt,titel,grund,beitraege=[]) {
    daten.fragen.push({id,abschnitt,titel,grund,beitraege,person,projekt:projekt.id,entwurf:'',verlauf:[],zeit:jetzt-3600000})
  }
  function beitrag(person,inhalt,minuten,antwortAuf) {
    return {person,inhalt,zeit:jetzt-minuten*60000,anzahl:0,zustimmung:[],antwortAuf}
  }
  frage('profil','Kontomenü','Was gehört ins Profilmenü?','Woran erkenne ich beim Öffnen, mit welchem Konto ich arbeite?',[
    beitrag(person,'Ich würde oben das Profilbild und den Namen zeigen.',32),
    beitrag(zweite,'Wo soll die Abmeldung stehen?',22),
    beitrag(zweite,'Und wenn noch kein Bild hinterlegt ist?',15,1),
    beitrag(person,'Dann nehmen wir die Initialen. Der Name bleibt daneben sichtbar.',8,3)
  ])
  frage('wechsel','Kontomenü','Wie wechseln wir das Konto?','Brauchen wir dafür einen eigenen Menüpunkt?')
  frage('einstieg','Startseite','Wo sehe ich meine offenen Aufgaben?','Ich möchte morgens sofort sehen, was noch ansteht.')
  Object.assign(aufgabe,{frage:'profil',unterchat:1})
  daten.fragen[0].unterchats=[{id:1,name:'Profilbild und Name',person},{id:2,name:'Abmeldung',person}]
}
