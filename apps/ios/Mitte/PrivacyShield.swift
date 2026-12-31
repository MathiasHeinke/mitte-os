import SwiftUI

/// A second switch to "inaktiv" must not cancel the running check.
struct Resumption {
    private var active = true
    private var inBackground = false
    private var run: UUID?
    var covered: Bool { !active || run != nil }

    mutating func change(_ phase: ScenePhase, needsCheck: Bool) -> UUID? {
        active = phase == .active
        if phase == .background { inBackground = true }
        guard active, inBackground else { return nil }
        inBackground = false
        guard needsCheck else { return nil }
        let id = UUID()
        run = id
        return id
    }

    mutating func done(_ id: UUID) {
        if run == id { run = nil }
    }
}

/// A separate window also covers modal sheets and full-screen views in the app switcher.
@MainActor
final class PrivacyShield {
    private var window: UIWindow?

    func show() {
        guard window == nil,
              let windowScene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first else { return }
        let cover = UIWindow(windowScene: windowScene)
        cover.rootViewController = UIHostingController(rootView: ZStack {
            Color.paper.ignoresSafeArea()
            Wordmark()
        })
        cover.overrideUserInterfaceStyle = .light
        cover.windowLevel = .alert + 1
        cover.isHidden = false
        window = cover
    }

    func hide() {
        window?.isHidden = true
        window = nil
    }
}
