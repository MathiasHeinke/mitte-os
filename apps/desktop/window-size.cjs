// Die Arbeitsfläche lässt Platz für Menüleiste und Dock, auch auf einem zweiten Bildschirm.
function zentriert(platz, kompakt = false) {
  const width = Math.min(platz.width, kompakt ? 820 : Math.max(720, Math.round(platz.width * .72)))
  const height = Math.min(platz.height, kompakt ? 554 : Math.max(480, Math.round(platz.height * .86)))
  return {
    x: platz.x + Math.round((platz.width - width) / 2),
    y: platz.y + Math.round((platz.height - height) / 2),
    width, height
  }
}

module.exports = {zentriert}
