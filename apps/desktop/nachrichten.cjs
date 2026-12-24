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

function hintergrund(sitzung, ort, melden, eintrag) {
  let timer, anfrage, vergleich = ''
  async function laden() {
    const lauf = new AbortController()
    anfrage = lauf
    try {
      const antwort = await sitzung.fetch(ort + '/api/stand?posteingang=1' + vergleich, {
        credentials: 'include', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.any([lauf.signal, AbortSignal.timeout(20000)])
      })
      if (lauf.signal.aborted) return
      if (antwort.status === 401) {
        stoppen()
        melden(null)
      } else if (antwort.status === 200) {
        const stand = await antwort.json()
        if (lauf.signal.aborted || !stand.konto || !Array.isArray(stand.post) || !stand.post.every(eintrag)) return
        vergleich = '&' + new URLSearchParams({seit: stand.version, privat: stand.privat})
        melden(stand.post.length, stand)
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

module.exports = {neueNachrichten, hintergrund}
