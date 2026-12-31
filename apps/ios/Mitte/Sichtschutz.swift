import SwiftUI

/// A second switch to "inaktiv" must not cancel the running check.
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

/// A separate window also covers modal sheets and full-screen views in the app switcher.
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
