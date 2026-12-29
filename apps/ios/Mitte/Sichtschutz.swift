import SwiftUI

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
        decke.windowLevel = .alert + 1
        decke.isHidden = false
        fenster = decke
    }

    func ausblenden() {
        fenster?.isHidden = true
        fenster = nil
    }
}
