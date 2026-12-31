const {suchanfrage,suchrang,suchfolge,fundstelle}=(()=>{
  // „König“ und „Koenig“ sind bei der Suche gleich. Andere Akzente wie in „René“ entfallen.
  const umschrift={ä:'ae',ö:'oe',ü:'ue',ß:'ss'}
  const trenner=/[\s\-/·\u2010-\u2014]+/g
  function suchform(wert) {
    const klein=String(wert??'').toLowerCase().replace(/[\u2010\u2011]/g,'-')
    if (!/[^\0-\x7f]/.test(klein)) return klein
    return klein.normalize('NFC').replace(/[äöüß]/g,z=>umschrift[z]).normalize('NFD').replace(/\p{M}/gu,'')
  }
  // „MIT-100“ bleibt eine Kennung. „mit 100 Euro“ bleibt normaler Text.
  const suchfolge=wert=>suchform(wert).replace(/\bmit-(?=\d)/g,'mit').replace(trenner,' ').trim()
  const istWortzeichen=zeichen=>/[\p{L}\p{N}]/u.test(zeichen||'')

  // Wortformen („Finanzierung“ ↔ „finanzieren“) und Umlautwechsel („Passwort“ ↔ „Passwörter“)
  // ergänzen direkte Treffer nachrangig. Verglichen werden ganze Wörter, keine Wortteile.
  const entumlauten=wert=>wert.replace(/ae/g,'a').replace(/oe/g,'o').replace(/(?<![aeq])ue/g,'u')
  const endungen=[['ungen',3,'ung'],['ung',3],['ern',4],['en',3],['er',3],['es',3],['em',3],['et',4],['e',3],['n',4],['s',4]]
  // Diese Wörter gleichen dem Stamm eines anderen Wortes, etwa „seit“ und „Seite“ oder „mein“ und „Meinung“.
  const ohneWortformen=new Set(('mein meine meinem meinen meiner meines dein deine deinem deinen deiner deines '+
    'sein seine seinem seinen seiner seines ein eine einem einen einer eines ander andere anderem anderen anderer anderes '+
    'sich seit schon los unter unten ueber wegen wurde wurden wuerde wuerden internet reis').split(' '))
  // Bei kurzen Stämmen ist „er“ oft Teil des Namens oder Berufs („Müller“, „Bürger“).
  const kurzeMehrzahl=new Set('amt bild buch dach dorf fach feld geld glas grab haus holz kind land lied loch rad rand rat wald wort'.split(' '))
  function wortformen(wort) {
    const formen=[{stamm:wort,ende:''}]
    const partizip=/^(.+ier)t(?:e[nmrs]?)?$/.exec(wort), aufA=/^(.+m)as?$/.exec(wort)
    if (partizip) formen.push({stamm:partizip[1],ende:'iert'})
    if (aufA && aufA[1].length>2) formen.push({stamm:aufA[1],ende:'a'})
    for (const [ende,min,art=ende] of endungen) {
      if (!wort.endsWith(ende) || wort.length-ende.length<min) continue
      const stamm=wort.slice(0,-ende.length)
      if (ende==='er' || ende==='ern') {
        const grundform=entumlauten(stamm)
        if (grundform.length<=4 && !kurzeMehrzahl.has(grundform)) continue
      }
      formen.push({stamm,ende:art})
    }
    return formen
  }
  // Am Ende einer Zusammensetzung („Teamsitzung“) zählt nur ein ausreichend langer Stamm.
  const gleicherStamm=(a,b)=>a===b || entumlauten(a).length>5 && b.endsWith(a)
  function gleicheForm(a,b) {
    // „Prüfung“ gehört zu „prüfen“, aber „Bildung“ nicht zu „Bild“ und „Zeitung“ nicht zu „Zeiten“.
    if ((a.ende==='ung')!==(b.ende==='ung')) {
      const verb=a.ende==='ung'?b.ende:a.ende
      return ['en','n','et','iert'].includes(verb) && a.stamm!=='zeit' && gleicherStamm(a.stamm,b.stamm)
    }
    if (gleicherStamm(a.stamm,b.stamm)) return true
    // Ein Umlaut kommt mit einer Endung hinzu. Bei gleicher Endung sind es zwei Wörter wie „zählen“ und „zahlen“.
    if (a.ende===b.ende) return false
    const [ohneA,ohneB]=[a,b].map(form=>entumlauten(form.stamm))
    const mehr=(a.stamm.length-ohneA.length)-(b.stamm.length-ohneB.length)
    return !!mehr && ['e','er','en','ern'].includes((mehr>0?a:b).ende) && gleicherStamm(ohneA,ohneB)
  }
  // Das Muster findet Stellen, an denen eine Form des Wortes stehen kann. Danach entscheidet das ganze Wort.
  function suchteil(wort) {
    // Lange eingefügte Zeichenfolgen nur wörtlich suchen. Dafür kein Suchmuster erzeugen.
    if (wort.length>80) return {}
    const fest=ohneWortformen.has(wort) || !/^[\p{L}\p{N}]+$/u.test(wort), formen=wortformen(wort), bekannt=new Map()
    const stamm=fest?wort:formen.reduce((kurz,form)=>form.stamm.length<kurz.length?form.stamm:kurz,wort)
    const muster=stamm.replace(/[^\p{L}\p{N}]/gu,'\\$&').replace(/ae|oe|ue|[aou]/g,vokal=>vokal[0]+'e?')
    function passt(anderes) {
      if (!bekannt.has(anderes)) bekannt.set(anderes,anderes===wort || !fest && !ohneWortformen.has(anderes) &&
        wortformen(anderes).some(b=>formen.some(a=>gleicheForm(a,b))))
      return bekannt.get(anderes)
    }
    return {muster,passt}
  }
  // Ein eingegebener Bindestrich hält zusammen: „E-Mail“ sucht nicht nach „e“ und „mail“.
  function suchbegriffe(wert) {
    // Auch „MIT 100“ und „E Mail“ in der Eingabe als einen Begriff behandeln.
    const eingabe=suchform(wert).replace(/\bmit\s+(\d{2,})\b/g,'mit$1').replace(/\be\s+mail\b/g,'e-mail')
    return eingabe.split(/\s+/).map(suchfolge).filter(Boolean).map(folge=>{
      const teile=folge.split(' ').map(suchteil)
      const kennung=/^mit\d+$/.test(folge)
      return {folge,kennung,gebunden:teile.length>1 || kennung,kompakt:folge.replaceAll(' ',''),teile,verbunden:new Map()}
    })
  }
  function direkteStelle(inhalt,{folge,gebunden,kennung},ab=0) {
    let stelle=inhalt.indexOf(folge,ab)
    while (stelle>=0 && (gebunden && istWortzeichen(inhalt[stelle-1]) || kennung && istWortzeichen(inhalt[stelle+folge.length]))) {
      stelle=inhalt.indexOf(folge,stelle+1)
    }
    return stelle
  }
  // Prüft nur Wörter an passenden Stellen, damit lange Texte nicht vollständig zerlegt werden.
  function gebeugteStelle(inhalt,{teile,kennung},ab=0) {
    if (kennung || teile.some(teil=>!teil.muster)) return
    const [erster,...weitere]=teile
    if (weitere.some(teil=>inhalt.search(teil.muster)<0)) return
    const muster=new RegExp(erster.muster,'g')
    muster.lastIndex=ab
    for (let fund;fund=muster.exec(inhalt);) {
      let von=fund.index, bis=muster.lastIndex
      while (von>ab && istWortzeichen(inhalt[von-1])) von--
      while (istWortzeichen(inhalt[bis])) bis++
      if (erster.passt(inhalt.slice(von,bis))) {
        let ende=bis
        const folgt=weitere.every(teil=>{
          const wort=/^ [\p{L}\p{N}]+/u.exec(inhalt.slice(ende,ende+80))?.[0]
          ende+=wort?.length||0
          return wort && teil.passt(wort.slice(1))
        })
        if (folgt) return [von,ende]
      }
      muster.lastIndex=bis
    }
  }
  // „Email“ und „E-Mail“ sind gleich, auch in „E-Mail-Adresse“.
  function zusammengeschrieben(inhalt,roh,{kompakt,gebunden,verbunden,kennung}) {
    if (kennung || kompakt.length<4) return false
    const gesucht={folge:kompakt,gebunden:true}
    if (gebunden && direkteStelle(inhalt,gesucht)>=0) return true
    if (!/[-\u2010\u2011]/.test(roh)) return false
    roh=roh.replace(/[\u2010\u2011]/g,'-')
    for (let i=roh.indexOf('-');i>=0;) {
      let von=i, bis=i+1
      while (von && /\S/.test(roh[von-1])) von--
      while (bis<roh.length && /\S/.test(roh[bis])) bis++
      const wort=roh.slice(von,bis)
      if (!verbunden.has(wort)) verbunden.set(wort,direkteStelle(suchfolge(wort.replaceAll('-','')),gesucht)>=0)
      if (verbunden.get(wort)) return true
      i=roh.indexOf('-',bis)
    }
    return false
  }
  const kommtVor=(inhalt,roh,begriff)=>direkteStelle(inhalt,begriff)>=0 || !!gebeugteStelle(inhalt,begriff) ||
    zusammengeschrieben(inhalt,roh||'',begriff)

  // Formatierung kann mitten in einem Begriff liegen. Nur mögliche Markdown-Texte aufbereiten.
  function suchanfrage(wert,auszuege=new Map(),kurz=t=>beitraege.kurz(t,' ')) {
    const begriffe=suchbegriffe(wert)
    const suche=begriffe.map(b=>b.folge).join(' ')
    const folge={folge:suche,teile:begriffe.flatMap(b=>b.teile),gebunden:begriffe[0]?.gebunden,kennung:begriffe.at(-1)?.kennung}
    function lesetext(text) {
      if (!text || !/[*_~`[\\&<]/.test(text)) return text||''
      if (!auszuege.has(text)) auszuege.set(text,kurz(text))
      return auszuege.get(text)
    }
    function bewerten(titel,texte,kuerzel) {
      const lesbar=texte.map(lesetext)
      const alles=lesbar.map(suchfolge).join('\n')
      const direkt=begriffe.every(b=>direkteStelle(alles,b)>=0)
      if (!direkt) {
        // Linkadressen bleiben suchbar, ergeben allein aber keinen Auszug.
        const sichtbar=lesbar.join('\n')
        if (!begriffe.every(b=>kommtVor(alles,sichtbar,b))) {
          if (!lesbar.some((t,i)=>t!==(texte[i]||''))) return
          const roh=texte.join('\n'), inhalt=suchfolge(roh)
          if (!begriffe.every(b=>kommtVor(alles,sichtbar,b) || kommtVor(inhalt,roh,b))) return
        }
      }
      const name=suchfolge(titel)
      const imTitel=begriffe.every(b=>direkt ? direkteStelle(name,b)>=0 : kommtVor(name,titel,b))
      const kuerzelPasst=!!kuerzel && suchfolge(kuerzel)===suche
      const genau=name===suche || kuerzelPasst
      const ort=imTitel?name:alles
      const stelle=direkteStelle(ort,folge)
      const zusammen=begriffe.length===1 || stelle>=0 || !direkt && !!gebeugteStelle(ort,folge)
      return {direkt,kuerzelPasst,genau,imTitel,zusammen,anfang:imTitel && stelle===0,
        mitAuszug:!genau && !imTitel,begriffe,folge,lesbar}
    }
    return {suche,bewerten}
  }

  // Direkte Treffer vor Wortformen, danach Titel vor Text und Wortfolgen vor Einzelwörtern.
  function suchrang(a,b) {
    return b.kuerzelPasst-a.kuerzelPasst || b.direkt-a.direkt || b.genau-a.genau || b.imTitel-a.imTitel ||
      b.anfang-a.anfang || b.zusammen-a.zusammen
  }

  // Zeigt die Textstelle, wenn Titel und Art allein den Treffer nicht erklären.
  function fundstelle({titel,art,mitAuszug,lesbar,begriffe,folge,direkt},nurText=false) {
    if (!mitAuszug) return ''
    const sichtbar=suchfolge(titel+' '+art)
    const gesucht=begriffe.filter(b=>direkt ? direkteStelle(sichtbar,b)<0 : !kommtVor(sichtbar,titel+' '+art,b))
    if (!gesucht.length) return ''
    let quelle='', max=0, start=-1
    for (const kurz of lesbar) {
      if (!kurz) continue
      const inhalt=suchfolge(kurz)
      const index=direkteStelle(inhalt,folge)
      if (index>=0) {
        quelle=kurz
        start=index
        break
      }
      const gebeugt=!direkt && begriffe.length>1 && gebeugteStelle(inhalt,folge)
      if (gebeugt) {
        quelle=kurz
        start=gebeugt[0]
        break
      }
      const punkte=gesucht.reduce((summe,b)=>summe+(direkteStelle(inhalt,b)>=0?101:kommtVor(inhalt,kurz,b)?100:0),0)
      if (punkte>max) {
        quelle=kurz
        max=punkte
      }
    }
    if (!quelle) return ''
    // Ein alleinstehendes Kombinationszeichen kann beim Normalisieren ganz entfallen.
    const teile=quelle.split(/\s+/).map(wort=>({wort,form:suchfolge(wort)})).filter(t=>t.form)
    const inhalt=teile.map(t=>t.form).join(' ')
    let laenge=0
    for (const teil of teile) {
      teil.von=laenge
      laenge+=teil.form.length+1
    }
    function teilBei(stelle) {
      let von=0, bis=teile.length-1
      while (von<bis) {
        const mitte=Math.ceil((von+bis)/2)
        if (teile[mitte].von<=stelle) von=mitte
        else bis=mitte-1
      }
      return von
    }
    // Liefert die Nummern der Wörter, in denen ein Begriff steht.
    function treffer(begriff,direkt) {
      const nummern=[]
      // Ein einzelner Buchstabe neben anderen Begriffen soll nicht fast jedes Wort hervorheben.
      const ganzesWort=begriff.folge.length===1 && begriffe.length>1
      for (let ab=0;ab<inhalt.length;) {
        let bereich
        if (direkt) {
          const von=direkteStelle(inhalt,begriff,ab)
          if (von>=0) bereich=[von,von+begriff.folge.length]
        } else bereich=gebeugteStelle(inhalt,begriff,ab)
        if (!bereich) break
        const [von,bis]=bereich
        if (!direkt || !ganzesWort || !istWortzeichen(inhalt[von-1]) && !istWortzeichen(inhalt[bis])) {
          for (let i=teilBei(von);i<=teilBei(bis-1);i++) nummern.push(i)
        }
        ab=bis
      }
      if (!direkt) teile.forEach((t,i)=>{ if (zusammengeschrieben(t.form,t.wort,begriff)) nummern.push(i) })
      return nummern
    }
    const erste=direkt=>gesucht.flatMap(b=>treffer(b,direkt)).reduce((a,b)=>Math.min(a,b),Infinity)
    let position=start>=0?teilBei(start):erste(true)
    if (position===Infinity) position=erste(false)
    if (position===Infinity) return ''
    const markiert=new Set(begriffe.flatMap(b=>[...treffer(b,true),...treffer(b,false)]))
    let anfang=position, vorlauf=0
    while (anfang>0 && (vorlauf+=teile[anfang-1].wort.length+1)<=24) anfang--
    if (nurText) return (anfang?'… ':'')+teile.slice(anfang,position+24).map(t=>t.wort).join(' ')
    const davor=teile.slice(anfang,position).map(t=>text(t.wort)).join(' ')
    return (anfang?'… ':'')+(davor?`<span class="vorlauf">${davor} </span>`:'')+
      teile.slice(position,position+24).map(({wort},i)=>markiert.has(position+i)?`<mark>${text(wort)}</mark>`:text(wort)).join(' ')
  }
  return {suchanfrage,suchrang,suchfolge,fundstelle}
})()

if (typeof module!=='undefined') module.exports={suchanfrage,suchrang,suchfolge,fundstelle}
