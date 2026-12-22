// Vorschau, HTML-Mail und Textfassung verwenden dieselben Inhalte und dasselbe Ziel.
export function einladung(ursprung,name) {
  const titel='Deine Einladung zu MITTE'
  const ziel=ursprung+'/einladung'
  const einleitung=name+' lädt dich ein, an MITTE mitzuarbeiten.'
  const idee='Wie können mehr Menschen politische Entscheidungen mitgestalten? Bei MITTE entwickeln wir dafür gemeinsam Software, deren Code allen offensteht.'
  const einstieg='In MITTE OS kannst du eine Frage stellen, einen Entwurf kommentieren oder eine Aufgabe übernehmen. Dafür brauchst du keine Programmierkenntnisse.'
  const hinweis='Registriere dich mit der E-Mail-Adresse, an die diese Einladung ging. Halte ein Profilfoto, deinen Ort und eine Authenticator-App für den zweiten Anmeldefaktor bereit. Du kannst den QR-Code am Computer anzeigen oder den Schlüssel auf deinem Smartphone eingeben.'
  const ende='Du hast keine Einladung erwartet? Dann kannst du diese E-Mail einfach ignorieren.'
  const text=['Willkommen bei MITTE.',einleitung,idee,einstieg,'Einladung annehmen → '+ziel,hinweis,ende].join('\n\n')
  const sicher=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const html=`<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${titel}</title>
  <style>
    @media (max-width:560px) {
      .rand{padding:12px 8px!important}
      .brief{padding:22px 20px 24px!important}
      h1{font-size:30px!important;line-height:34px!important}
    }
  </style>
</head>
<body style="margin:0;background:#f3f0e9">
  <div style="display:none;max-height:0;overflow:hidden">${sicher(einleitung)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f0e9">
    <tr><td class="rand" align="center" style="padding:32px 12px">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fffefa;border:1px solid #e6e1d8;border-radius:20px">
        <tr><td class="brief" style="padding:28px 40px 32px;font-family:Arial,Helvetica,sans-serif;color:#1b1a18;font-size:16px;line-height:25px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td><img width="46" height="46" src="${ursprung}/medien/favicon.png" alt="M." style="display:block"></td>
            <td align="right" style="font:14px Arial,sans-serif;color:#706b62">Einladung zu MITTE OS</td>
          </tr></table>
          <h1 style="margin:22px 0 14px;font-size:38px;letter-spacing:-1.6px;line-height:43px">Willkommen bei MITTE.</h1>
          <p style="margin:0 0 16px">${sicher(einleitung)}</p>
          <p style="margin:0 0 14px;color:#403d39">${idee}</p>
          <p style="margin:0 0 24px;color:#403d39">${einstieg}</p>
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td bgcolor="#b12d1a" style="border-radius:28px"><a href="${ziel}" style="display:inline-block;padding:13px 22px;font:bold 16px/22px Arial,sans-serif;text-decoration:none;color:#ffffff">Einladung annehmen &nbsp;→</a></td>
          </tr></table>
          <p style="margin:12px 0 26px;color:#6b655c;font-size:13px;line-height:19px">${hinweis}</p>
          <img width="518" src="${ursprung}/medien/mitte-os.png" alt="Beispiel aus MITTE OS – so diskutieren Mitglieder offene Fragen." style="display:block;width:100%;max-width:518px;height:auto;border-radius:12px;border:1px solid #e8e3da">
          <p style="margin:21px 0 0;text-align:center;font-size:15px;letter-spacing:-.3px;font-weight:bold">Mitdenken. Mitreden. Mitgestalten.</p>
        </td></tr>
      </table>
      <p style="max-width:500px;margin:18px auto 0;color:#6b655c;font:12px/18px Arial,sans-serif">${ende}</p>
    </td></tr>
  </table>
</body></html>`
  return {titel,text,html}
}
