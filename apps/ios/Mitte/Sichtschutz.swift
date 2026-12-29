import SwiftUI

/// Ein zweiter Wechsel zu „inaktiv“ darf die laufende Prüfung nicht aufheben.
struct Wiederaufnahme {
    private var aktiv = true
    private var imHintergrund = false
    private var lauf: UUID?
    var verdeckt: Bool { !aktiv || lauf != nil }

    mutating func wechsel(_ phase: ScenePhase, pruefungNoetig: Bool) -> UUID? {
        aktiv = phase == .active
        if phase == .background { imHintergrund = true }
        guard aktiv, imHintergrund else { return nil }
        imHintergrund = false
        guard pruefungNoetig else { return nil }
        let id = UUID()
        lauf = id
        return id
    }

    mutating func fertig(_ id: UUID) {
        if lauf == id { lauf = nil }
    }
}

/// Ein eigenes Fenster deckt auch modale Blätter und Vollbildansichten im App-Umschalter ab.
@MainActor
final class Sichtschutz {
    private var fenster: UIWindow?

    func zeigen() {
        guard fenster == nil,
              let szene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first else { return }
        let decke = UIWindow(windowScene: szene)
        decke.rootViewController = UIHostingController(rootView: ZStack {
            Color.papier.ignoresSafeArea()
            Wortmarke()
        })
        decke.overrideUserInterfaceStyle = .light
        decke.windowLevel = .alert + 1
        decke.isHidden = false
        fenster = decke
    }

    func ausblenden() {
        fenster?.isHidden = true
        fenster = nil
    }
}
