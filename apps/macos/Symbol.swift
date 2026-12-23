import AppKit

// Das Symbol der DMG-Datei im Finder ist vom Symbol des geöffneten Laufwerks getrennt.
let datei = CommandLine.arguments[1]
guard let bild = NSImage(contentsOfFile: CommandLine.arguments[2]),
      NSWorkspace.shared.setIcon(bild, forFile: datei, options: []) else {
    fatalError("Das Symbol der Installationsdatei konnte nicht gesetzt werden.")
}
