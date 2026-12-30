// Die Sortierung ist vom Nachrichtenbestand getrennt. Bestehende Kommentar-,
// Aufgaben- und Entwurfskennungen ändern sich beim Umordnen nicht.
const kanalplan=(()=>{
  const key=(quelle,id)=>quelle+':'+id
  const normal=s=>s.trim().normalize('NFC').toLowerCase()
  function lesen(p,fragen) {
    const plan=JSON.parse(JSON.stringify(p.kanalplan||[]))
    const threads=new Map(),verteilt=new Set()
    for (const a of plan) for (const t of a.threads) {
      threads.set(t.id,t)
      for (const k of t.chats) verteilt.add(k)
    }
    for (const f of fragen) {
      if (f.projekt!==p.id || f.vorstellung) continue
      let t=threads.get(f.id)
      if (!t) {
        const name=f.abschnitt||'Ohne Abschnitt'
        let a=plan.find(a=>normal(a.name)===normal(name))
        if (!a) {
          a={id:'a-'+f.id,name,threads:[]}
          plan.push(a)
        }
        t={id:f.id,chats:[]}
        a.threads.push(t)
        threads.set(f.id,t)
      }
      for (const c of f.unterchats||[]) {
        const k=key(f.id,c.id)
        if (!verteilt.has(k)) t.chats.push(k)
      }
    }
    return plan
  }
  function ort(plan,frage,chat) {
    for (const a of plan) for (const t of a.threads) {
      if (chat?t.chats.includes(key(frage,chat)):t.id===frage) return {a,t}
    }
    return {}
  }
  function verschieben(plan,art,von,nach,vor) {
    const container=art==='thread'?plan:plan.flatMap(a=>a.threads)
    const liste=e=>art==='thread'?e.threads:e.chats
    const passt=(eintrag,id)=>(art==='thread'?eintrag.id:eintrag)===id
    const quelle=container.find(e=>liste(e).some(v=>passt(v,von)))
    const ziel=container.find(e=>e.id===nach)
    if (!quelle || !ziel || von===vor || vor && !liste(ziel).some(v=>passt(v,vor))) return false
    const [wert]=liste(quelle).splice(liste(quelle).findIndex(v=>passt(v,von)),1)
    liste(ziel).splice(vor?liste(ziel).findIndex(v=>passt(v,vor)):liste(ziel).length,0,wert)
    return true
  }
  function gueltig(alt,neu) {
    const vorher=new Map(alt?.projekte.map(p=>[p.id,p]))
    for (const p of neu.projekte) {
      const basis=vorher.get(p.id)?.kanalplan
      if (p.kanalplan===undefined && !basis) continue
      if (!Array.isArray(p.kanalplan)) return false
      const abschnitte=new Set(),namen=new Set(),threads=new Set(),chats=new Map()
      for (const f of neu.fragen) if (f.projekt===p.id && !f.vorstellung) {
        threads.add(f.id)
        for (const c of f.unterchats||[]) chats.set(key(f.id,c.id),normal(c.name))
      }
      for (const a of p.kanalplan) {
        if (!a || typeof a.id!=='string' || !/^[a-z0-9-]+$/.test(a.id) || abschnitte.has(a.id) ||
            typeof a.name!=='string' || !a.name.trim() || a.name.trim()!==a.name || a.name.length>60 ||
            /[\p{Cc}]/u.test(a.name) || namen.has(normal(a.name)) || !Array.isArray(a.threads)) return false
        abschnitte.add(a.id)
        namen.add(normal(a.name))
        for (const t of a.threads) {
          if (!t || !threads.delete(t.id) || !Array.isArray(t.chats)) return false
        }
      }
      if (basis?.some(a=>!abschnitte.has(a.id))) return false
      // Auch noch nicht manuell einsortierte neue Chats zählen am Ziel.
      for (const a of lesen(p,neu.fragen)) for (const t of a.threads) {
        const belegung=new Set()
        for (const k of t.chats) {
          const name=chats.get(k)
          if (!name || belegung.has(name)) return false
          belegung.add(name)
          chats.delete(k)
        }
      }
    }
    return true
  }
  return {lesen,ort,verschieben,gueltig,key}
})()
if (typeof module!=='undefined') module.exports=kanalplan
