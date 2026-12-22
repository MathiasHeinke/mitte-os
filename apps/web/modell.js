// Vier Bausteine in Parallelprojektion. Oberseite, Kante und Kontaktlicht
// teilen sich dieselbe Kontur, auch wenn eine andere Ebene ausgewählt wird.
function systembild(aktiv) {
  const reihe = (anzahl, funktion) => Array.from({length: anzahl}, (_, i) => funktion(i)).join('')
  const kontur = 'M-192 -13 L-28 -92 Q0 -105 28 -92 L192 -13 Q220 0 192 13 L28 92 Q0 105 -28 92 L-192 13 Q-220 0 -192 -13Z'
  const pfad = (fuellung, y = 0, zusatz = '') => `<path d="${kontur}" transform="translate(0 ${y})" fill="${fuellung}" ${zusatz}/>`
  const kante = (farbe, y, breite, deckung) => pfad('none', y, `stroke="${farbe}" stroke-width="${breite}" opacity="${deckung}"`)
  const verlauf = (id, farben, winkel = '') => `<linearGradient id="${id}" ${winkel}>${farben.split(' ').map((farbe, i, liste) => {
    const [ton, ort] = farbe.split(':')
    return `<stop offset="${ort ?? i/(liste.length-1)}" stop-color="#${ton}"/>`
  }).join('')}</linearGradient>`
  const metall = 'a4acb5:0 f7f9fa:.018 e3e6e9:.07 cdd1d6:.25 b9bec4:.45 c7cdd3:.48 f5f7f9:.505 e8ebef:.54 bfc5cd:.85 d3d9df:.96 f5f7fb:.99 c0c6ce:1'
  const graphit = '484c51:0 737981:.012 3c4047:.06 202328:.36 15181d:.47 282c33:.50 60666e:.54 464951:.65 292c32:.93 3f434b:.99 27292f:1'
  const feuer = 'ff6017:0 ffc296:.015 ff6420:.055 f1480d:.22 dc2801:.44 ff5314:.475 ffa661:.498 ffdda0:.51 ff8b34:.54 ff5d00:.65 ff4300:.94 ffa66c:.984 fd5504:1'
  const schraeg = 'x1="15%" y1="0%" x2="78%" y2="100%"'
  const def = `<defs>
    ${verlauf('aluminium', metall)}
    ${verlauf('schiefer', graphit)}
    ${verlauf('orange', feuer)}
    ${verlauf('keramik','d9dfe6 f7f9fb ffffff f7f8fa e3e7ed f6f8fb',schraeg)}
    ${verlauf('glas','88919d d3dbe4 adb7c6 edf1f6 b1bbc4',schraeg)}
    ${verlauf('dunkel','202429 444950 24292e 353b42 525861',schraeg)}
    ${verlauf('bernstein','ff5111 ff8237 ff4c05 ff5b0d ff9940 ff5107',schraeg)}
    ${verlauf('licht','fff8eb fff8d8 ffb482 ffe4c3 fffbed')}
    ${verlauf('gravur','34373a 585b5f 24262a',schraeg)}
    <filter id="weich" x="-80%" y="-100%" width="260%" height="300%"><feGaussianBlur stdDeviation="17"/></filter>
    <filter id="nah" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
    <clipPath id="flaechenclip">${pfad('#fff')}</clipPath>
    <pattern id="raster" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#fff" opacity=".69"/></pattern>
    <pattern id="lochung" width="4.3" height="4.3" patternUnits="userSpaceOnUse"><circle cx="2" cy="2.45" r="1.25" fill="#fff" opacity=".32"/><circle cx="2" cy="2" r="1.25" fill="#15171b"/></pattern>
    <pattern id="rillen" width="2.5" height="3" patternUnits="userSpaceOnUse"><path d="M1 0V3" stroke="#fff" stroke-opacity=".19" stroke-width=".6"/></pattern>
    <pattern id="korn" width="160" height="160" patternUnits="userSpaceOnUse"><filter id="material"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" stitchTiles="stitch"/></filter><rect width="160" height="160" filter="url(#material)"/></pattern>
  </defs>`
  // Die Kontur der MITTE-Wortmarke folgt dem Punktraster der Startseite.
  const logo = 'M0 0H35L56 65.625 77 0H112V100H86V40.625L67 100H45L26 40.625V100H0Z M118 0h26v100h-26Z M150 0h174v23H295v77h-26V23h-64v77h-26V23h-29Z M330 0h74v23h-48v15h41v23h-41v16h48v23h-74Z M410 77h23v23h-23Z'
  const aufdruck = `<g transform="scale(.34) translate(-216.5 -50)"><path d="${logo}" fill="${'white'}" transform="translate(1.6 1.6)"/><path d="${logo}" fill="url(#gravur)"/></g>`
  const bahnen = reihe(4, i => `<g transform="rotate(${90*i})">${reihe(15,j=>{
    const a= (j-7)*6, b= (j-7)*11, y= -58-(j*5%7)*3, ende = -116 + (j*7%5)*6
    return `<path d="M${a} -48V${y}L${b} ${y-Math.abs(b-a)}V${ende}" fill="none" stroke-width="1"/><circle cx="${b}" cy="${ende}" r="1.8" stroke="none"/>`
  })}</g>`)
  const ebenen = [
    aufdruck,
    `<g stroke="currentColor" fill="currentColor" opacity=".56">${bahnen}</g>
    <rect x="-47" y="-47" width="94" height="94" rx="8" fill="currentColor" fill-opacity=".09" stroke="currentColor"/>
    <rect x="-40" y="-40" width="80" height="80" rx="5" fill="url(#raster)" opacity=".8"/>`,
    reihe(9,i=> `<g transform="translate(${(i%3-1)*76} ${(Math.floor(i/3)-1)*76})">
      <rect x="-32" y="-32" width="64" height="64" rx="7" stroke="#38404b" stroke-width="2" opacity=".45"/>
      <rect x="-36" y="-36" width="64" height="64" rx="7" fill="url(#aluminium)" stroke="#fff" stroke-width="1.4"/>
      <rect x="-35" y="-35" width="62" height="62" rx="7" fill="url(#keramik)" opacity=".4"/>
      <rect x="-28" y="-28" width="48" height="48" rx="4" fill="url(#raster)"/>
    </g>`),
    `<rect x="-123" y="-123" width="246" height="246" rx="16" fill="url(#lochung)" opacity=".85"/>`
  ]
  function schicht(i) {
    const an = i===aktiv, basis=i===3
    const oben= an?'bernstein':['keramik','glas','glas','dunkel'][i]
    const seite= an?'orange':basis?'schiefer':'aluminium'
    const dicke=[19,23,17,29][i]
    const rand = `M-206 0 Q-206 6.5 -192 13L-28 92Q0 105 28 92L192 13Q206 6.5 206 0v${dicke}q0 6.5 -14 13l-164 79q-28 13 -56 0l-164 -79q-14 -6.5 -14 -13Z`
    const schatten = an ? '#ff5812' : '#1c2736'
    const kontakt = aktiv===i-1 ? '#ff5410':'#1a2230'
    return `<g class="platte" data-teil="${i}" transform="translate(420 ${110+i*108})">
      <g pointer-events="none">
      ${basis?pfad('#262931',58,'filter="url(#weich)" opacity=".24"'):''}
      ${pfad(schatten,dicke+12,`opacity="${an?.52:.2}" filter="url(#weich)"`)}
      ${pfad(schatten,dicke+2,`opacity="${an?.45:.14}" filter="url(#nah)"`)}
      </g>
      ${pfad('url(#'+seite+')',dicke)}
      <path d="${rand}" fill="url(#${seite})"/>
      <path d="${rand}" fill="url(#korn)" opacity=".1"/>
      ${basis?`<path d="${rand}" fill="url(#rillen)"/>`:''}
      ${kante(an?'#ff8d29':'#202e43',dicke,.9,.42)}
      ${kante(an?'#fff095':'#ffffff',dicke-1,1,an?.87:.42)}
      ${an?kante('#ffb43e',dicke-4,2,.75):kante(basis?'#11151a':'#777f88',dicke-3,1,.6)}
      ${kante(an?'#ffb559':'#f6fcff',3,1,.5)}
      ${pfad('url(#'+oben+')')}
      <g clip-path="url(#flaechenclip)">
        ${i?pfad(kontakt,-105,`opacity="${an?.24:.35}" filter="url(#weich)"`):''}
        <g transform="matrix(.78 .375 -.78 .375 0 0)" color="${an?'#fff9c1':'#66717d'}">
          <rect x="-128" y="-128" width="256" height="256" rx="20" stroke="${an?'#ffe9b6':'#fff'}" stroke-width="1" opacity=".65" fill="none"/>
          ${ebenen[i]}
        </g>
        ${pfad('url(#korn)',0,'opacity=".13"')}
      </g>
      ${kante(an?'url(#licht)':'#fff',0,1.8,1)}
      ${i===3?`<g transform="matrix(1 -.48 0 1 98 66)">${reihe(3,k=>`<rect x="${k*10}" y="-2" rx="1.4" width="6" height="3" fill="${['#a6aeb6','#ff5425','#ffbd40'][k]}"/>`)}</g>`:''}
    </g>`
  }
  return `<svg viewBox="0 0 840 580" aria-hidden="true">${def}
    ${[3,2,1,0].map(i=>schicht(i)).join('')}
    <g fill="none" stroke="#68727e" stroke-width=".9" stroke-dasharray="3 5" opacity=".53" pointer-events="none">
      ${reihe(3,i=> `<path transform="translate(420 ${110+i*108})" d="M-199 26v70M199 26v70M0 125v91"/>`)}
    </g>
    </svg>`
}

// Kleine Ansichten der vier vorgeschlagenen Funktionen.
function miniatur(i) {
  const tafel = (x,y,w,h,r=10)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="white" stroke="#d8dce2" filter="url(#schatten${i})"/>`
  const linie = (x,y,ende,farbe='#d3d7dc',breite=5)=>`<path d="M${x} ${y}H${ende}" stroke="${farbe}" stroke-width="${breite}" stroke-linecap="round"/>`
  const papier = (x,farbe) => `${tafel(x,24,85,96)}
    ${linie(x+14,42,x+42,'#565d65',6)}${linie(x+14,59,x+69)}
    ${linie(x+14,71,x+55)}${linie(x+14,83,x+65,farbe)}${linie(x+14,95,x+39)}`
  const haken = (x,y) => `<g transform="translate(${x} ${y})"><circle r="13" fill="#ff6424"/><path d="M-5 0l3.5 3.5 7-7" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>`
  const bild = [
    `${papier(33,'#ffc4a4')}${papier(133,'#ff6424')}<circle cx="125" cy="72" r="13" fill="#262b31"/><path d="M120 72h10m-4-4 4 4-4 4" fill="none" stroke="white" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/>`,
    `${tafel(49,21,152,102)}${linie(67,40,152,'#565d65',6)}
      ${[62,82,102].map((y,j)=>`
        <rect x="65" y="${y-6}" width="12" height="12" rx="3" fill="${j===2?'#e7e9ec':'#ff6424'}"/>
        ${j===2?'':`<path d="M68 ${y}l2 2 4-4" fill="none" stroke="white" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`}
        ${linie(89,y,[180,141,163][j])}`).join('')}`,
    `${tafel(52,26,146,92)}${linie(71,45,145,'#565d65',6)}${linie(71,61,174)}${linie(71,74,132)}
      <circle cx="78.5" cy="96.5" r="10" fill="#edb08e"/>
      <circle cx="93.5" cy="96.5" r="10" fill="#86a8c7" stroke="white" stroke-width="2"/>
      ${haken(182,100)}`,
    `<path d="M58 31v82" stroke="#aab1b9" stroke-width="2" stroke-dasharray="3 3"/>
      ${[32,72,112].map((y,j)=>`${tafel(79,y-15,124-j*17,30,8)}
      <circle cx="58" cy="${y}" r="6" stroke="white" stroke-width="2" fill="${j?'#acb3bc':'#ff6424'}"/>
      ${linie(93,y,180-j*19,j?'#c5cbd1':'#565d65')}`).join('')}`
  ][i]
  return `<svg class="miniatur" viewBox="0 0 250 144" aria-hidden="true"><defs><filter id="schatten${i}" x="-40%" y="-40%" width="180%" height="220%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#27354f" flood-opacity=".11"/></filter></defs>${bild}</svg>`
}
