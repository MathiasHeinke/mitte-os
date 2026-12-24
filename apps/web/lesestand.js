// Dieselben Regeln für die Webansicht und für den Hintergrundabgleich mit dem Server.
const nachrichtenregeln = (() => {
  const direkt = name => 'nachrichten/mitglied-' + encodeURIComponent(name)
  const namenliste = new Intl.ListFormat('de')

  // Ein Gespräch gehört genau diesem Personenkreis, unabhängig von Absender und Reihenfolge.
  function gespraeche(konto, nachrichten, namen, offen) {
    const ich = konto.name
    const raeume = new Map()
    for (const name of namen) {
      if (name !== ich) raeume.set(JSON.stringify([name]), {name, an:[name], ziel:direkt(name), verlauf:[], neu:[]})
    }
    for (const m of nachrichten) {
      const gruppe = Array.isArray(m.an)
      const alle = gruppe ? [m.von,...m.an] : [m.von,m.an]
      if (!alle.includes(ich)) continue
      const an = alle.filter(n=>n!==ich).sort()
      const key = JSON.stringify(an)
      if (gruppe && !raeume.has(key)) {
        const name = an.length<=3 ? namenliste.format(an) : an.slice(0,2).join(', ')+' und '+(an.length-2)+' weitere'
        raeume.set(key,{name,an,ziel:'nachrichten/gruppe-'+m.id,start:m.id,verlauf:[],neu:[],eingang:0})
      }
      const g = raeume.get(key)
      if (!g) continue
      // Beim gleichzeitigen Start derselben Runde bleibt auch der zuvor geöffnete Link gültig.
      if (gruppe && offen==='nachrichten/gruppe-'+m.id) g.ziel=offen
      g.verlauf.push(m)
      if (m.von===ich) continue
      if (gruppe) g.eingang++
      const neu = gruppe ? g.eingang>(konto.persoenlich?.gruppen?.[g.start]||0) : !m.gelesen.includes(ich)
      if (neu) g.neu.push(m)
    }
    return [...raeume.values()]
  }

  function lesestand(konto, raeume, aktuell) {
    const post = []
    let offen
    for (const g of raeume) {
      const ziel = g.ziel
      if (ziel === aktuell) {
        const letzte = g.verlauf.at(-1)
        offen = {ziel, id: letzte?.von === konto.name ? undefined : letzte?.id}
      } else {
        for (const m of g.neu) post.push({id:m.id, ziel})
      }
    }
    return {konto:konto.id, post, offen}
  }

  // An die App gehen ausschließlich Kennungen, Sprungziele und Versionsstände.
  function posteingang(profil, nachrichten, namen, version) {
    const raeume = gespraeche(profil, nachrichten, namen)
    const {konto, post} = lesestand(profil, raeume)
    return {konto, post, version, privat:profil.persoenlich?.stand || 0}
  }
  return {direkt, gespraeche, lesestand, posteingang}
})()

if (typeof module !== 'undefined') module.exports = nachrichtenregeln
