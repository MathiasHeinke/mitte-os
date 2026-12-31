// Der Link bleibt aus Zugriffsprotokollen heraus. Erst das Formular übermittelt ihn.
function einladungOeffnen() {
  if (!location.hash) return
  const link=location.hash.slice(1)
  history.replaceState(null,'',location.pathname)
  const form=document.createElement('form')
  form.method='post'
  form.action='/einladung'
  const feld=document.createElement('input')
  feld.type='hidden'
  feld.name='link'
  feld.value=/^[\w-]{32}$/.test(link)?link:''
  form.append(feld)
  document.body.append(form)
  form.submit()
}
window.addEventListener('hashchange',einladungOeffnen)
einladungOeffnen()
