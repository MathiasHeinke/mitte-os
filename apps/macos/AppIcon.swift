import AppKit

// Nur das eigene Programmpaket anpassen. Die signierten Dateien in Contents bleiben unverändert.
let werkzeug = URL(fileURLWithPath: CommandLine.arguments[0]).resolvingSymlinksInPath()
let programm = werkzeug.deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
guard programm.pathExtension == "app",
      werkzeug == programm.appendingPathComponent("Contents/MacOS/Mitte-Symbol") else { exit(1) }

let bild: NSImage?
switch CommandLine.arguments.dropFirst().first {
case "setzen":
    guard let symbol = NSImage(data: FileHandle.standardInput.readDataToEndOfFile()) else { exit(1) }
    bild = symbol
case "standard":
    bild = nil
default:
    exit(1)
}
guard NSWorkspace.shared.setIcon(bild, forFile: programm.path, options: []) else { exit(1) }
