import { fusszeile, mailvorlage } from './mailvorlage.mjs'

// Vorschau, HTML-Mail und Textfassung verwenden dieselben Inhalte und dasselbe Ziel.
export function einladung(ursprung,name) {
  const titel='Deine Einladung zu MITTE'
  const ziel=ursprung+'/einladung'
  const einleitung=name+' lädt dich ein, an MITTE mitzuarbeiten.'
  const idee='Wie können mehr Menschen politische Entscheidungen mitgestalten? Bei MITTE entwickeln wir dafür gemeinsam Software, deren Code allen offensteht.'
  const einstieg='In MITTE OS kannst du eine Frage stellen, einen Entwurf kommentieren oder eine Aufgabe übernehmen. Dafür brauchst du keine Programmierkenntnisse.'
  const hinweis='Registriere dich mit der E-Mail-Adresse, an die diese Einladung ging. Halte ein Profilfoto, deinen Ort und eine Authenticator-App für den zweiten Anmeldefaktor bereit. Du kannst den QR-Code am Computer anzeigen oder den Schlüssel auf deinem Smartphone eingeben.'
  const ende=fusszeile(ursprung,'Du hast keine Einladung erwartet? Dann kannst du diese E-Mail einfach ignorieren.',
    'Nach der Anmeldung Benachrichtigungen verwalten')
  const text=['Willkommen bei MITTE.',einleitung,idee,einstieg,'Einladung annehmen → '+ziel,hinweis,ende.text].join('\n\n')
  const html=mailvorlage({
    ursprung,titel,rubrik:'Einladung zu MITTE OS',ueberschrift:'Willkommen bei MITTE.',
    einleitung,absaetze:[idee,einstieg],aktion:{ziel,label:'Einladung annehmen'},hinweis,ende,
    bild:{quelle:ursprung+'/medien/mitte-os.png',text:'Beispiel aus MITTE OS – so diskutieren Mitglieder offene Fragen.'}
  })
  return {titel,text,html}
}
