import AppKit

// The icon of the DMG file in Finder is separate from the icon of the opened volume.
let datei = CommandLine.arguments[1]
guard let bild = NSImage(contentsOfFile: CommandLine.arguments[2]),
      NSWorkspace.shared.setIcon(bild, forFile: datei, options: []) else {
    fatalError("Das Symbol der Installationsdatei konnte nicht gesetzt werden.")
}
