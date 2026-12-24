// Nur dieser eine Pfad verknüpft Mitte mit den Passkeys auf mitte.de.
export default {
  fetch(anfrage, {MITTE_MAC_KENNUNG}) {
    if (anfrage.url !== 'https://mitte.de/.well-known/apple-app-site-association') {
      return new Response(null, {status: 404})
    }
    if (!['GET', 'HEAD'].includes(anfrage.method)) {
      return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}})
    }
    if (!/^[A-Z0-9]{10}\.de\.mitte\.os$/.test(MITTE_MAC_KENNUNG)) return new Response(null, {status: 503})
    const daten = {webcredentials: {apps: [MITTE_MAC_KENNUNG]}}
    return new Response(anfrage.method === 'HEAD' ? null : JSON.stringify(daten), {
      headers: {'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300'}
    })
  }
}
