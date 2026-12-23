// Wenn die Weboberfläche pausiert, gelten dieselben Lesestände wie in gemeinsam.js.
// Die erste Nachricht einer Gruppe bestimmt den Link und den persönlichen Lesestand.
function posteingang({profil, daten}) {
  const ich = profil.name, gruppen = new Map(), post = []
  for (const m of daten.nachrichten) {
    if (!Array.isArray(m.an)) {
      if (m.von !== ich && m.an === ich && !m.gelesen.includes(ich)) {
        post.push({id: m.id, ziel: 'nachrichten/mitglied-' + encodeURIComponent(m.von)})
      }
      continue
    }
    const namen = [m.von, ...m.an]
    if (!namen.includes(ich)) continue
    const schluessel = JSON.stringify(namen.sort())
    if (!gruppen.has(schluessel)) {
      gruppen.set(schluessel, {start: m.id, gelesen: profil.persoenlich?.gruppen?.[m.id] || 0})
    }
    if (m.von === ich) continue
    const gruppe = gruppen.get(schluessel)
    if (gruppe.gelesen > 0) gruppe.gelesen--
    else post.push({id: m.id, ziel: 'nachrichten/gruppe-' + encodeURIComponent(gruppe.start)})
  }
  return {konto: profil.id, post}
}

// Nur Kennungen für diese Sitzung merken. Derselbe Eingang kann sowohl im
// Hintergrund als auch kurz danach beim Einblenden der App gemeldet werden.
function neueNachrichten() {
  const bekannt = new Set()
  let konto, offen
  return function abgleichen(stand, aktiv) {
    const neu = []
    const wechsel = !stand || stand.konto !== konto
    if (wechsel) bekannt.clear()
    konto = stand?.konto
    for (const m of stand?.post || []) {
      if (!wechsel && !bekannt.has(m.id) && !(aktiv && stand.offen?.ziel === m.ziel)) neu.push(m)
      bekannt.add(m.id)
    }
    // Ein sichtbares Gespräch wird von der Website auch dann als gelesen behandelt,
    // wenn gerade eine andere App im Vordergrund ist.
    const jetzt = stand?.offen
    if (jetzt?.id) {
      if (!wechsel && !aktiv && offen?.ziel === jetzt.ziel && !bekannt.has(jetzt.id)) neu.push(jetzt)
      bekannt.add(jetzt.id)
    }
    offen = jetzt
    return neu
  }
}

function hintergrund(sitzung, ort, melden) {
  let timer, anfrage, vergleich = ''
  async function laden() {
    const lauf = new AbortController()
    anfrage = lauf
    try {
      const antwort = await sitzung.fetch(ort + '/api/stand' + vergleich, {
        credentials: 'include', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.any([lauf.signal, AbortSignal.timeout(20000)])
      })
      if (lauf.signal.aborted) return
      if (antwort.status === 401) {
        stoppen()
        melden(null)
      } else if (antwort.status === 200) {
        const stand = await antwort.json()
        if (lauf.signal.aborted) return
        const eingang = posteingang(stand)
        vergleich = '?' + new URLSearchParams({seit: stand.version, privat: stand.profil.persoenlich?.stand || 0})
        melden(eingang.post.length, eingang)
      }
    } catch {
      // Bei Netzverlust den letzten bekannten Zähler behalten.
    } finally {
      if (!lauf.signal.aborted) timer = setTimeout(laden, 10000)
    }
  }
  function stoppen() {
    clearTimeout(timer)
    anfrage?.abort()
    vergleich = ''
  }
  return {starten() { stoppen(); timer = setTimeout(laden, 3000) }, stoppen}
}

module.exports = {posteingang, neueNachrichten, hintergrund}
