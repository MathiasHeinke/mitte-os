import SwiftUI

@main
struct MitteApp: App {
    @StateObject private var model = MitteModel()
    @Environment(\.scenePhase) private var windowScene

    @State private var resumption = Resumption()
    @State private var shield = PrivacyShield()

    var body: some Scene {
        WindowGroup {
            ZStack {
                EntryView().accessibilityHidden(windowScene != .active || resumption.covered)
                if windowScene != .active || resumption.covered {
                    Color.paper.ignoresSafeArea()
                    Wordmark()
                }
            }
            .environmentObject(model)
            .preferredColorScheme(.light)
            .tint(.brandAccent)
            .task { await model.prepare() }
            .onOpenURL { model.openTarget($0) }
            .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                if let url = activity.webpageURL { model.openTarget(url) }
            }
            .onChange(of: windowScene) { _, fresh in
                let run = resumption.change(fresh, needsCheck: [.ready, .locked, .consent, .outage].contains(model.phase))
                if resumption.covered { shield.show() } else { shield.hide() }
                if let run {
                    Task {
                        await model.check(underShield: true)
                        resumption.done(run)
                        if !resumption.covered { shield.hide() }
                    }
                }
            }
            .alert("MITTE", isPresented: Binding(get: { model.notice != nil }, set: { if !$0 { model.notice = nil } })) {
                Button("OK") { model.notice = nil }
            } message: { Text(model.notice ?? "") }
        }
    }
}

extension Color {
    static let brandAccent = Color(red: 0.73, green: 0.21, blue: 0.11)
}

struct Wordmark: View {
    var width: CGFloat = 120
    var body: some View {
        Image("Wordmark")
            .resizable().scaledToFit().frame(width: width)
            .accessibilityLabel("MITTE")
    }
}

private struct EntryView: View {
    @EnvironmentObject private var model: MitteModel
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var settings = false

    var body: some View {
        ZStack {
            Color.paper.ignoresSafeArea()
            switch model.phase {
            case .ready: Workspace()
            case .checking, .authentication:
                VStack(spacing: 28) {
                    Wordmark()
                    ProgressView(model.phase == .authentication ? "Anmelden …" : "Version prüfen …")
                }
            case .selection, .locked, .consent, .outage:
                GeometryReader { geometry in
                    let landscape = geometry.size.width >= 650 && !typeSize.isAccessibilitySize
                    let arrangement = landscape ? AnyLayout(HStackLayout(spacing: 0)) : AnyLayout(VStackLayout(spacing: 0))
                    ScrollView {
                        arrangement {
                            wordmarkView
                                .frame(width: landscape ? geometry.size.width * 0.45 : nil,
                                       height: landscape ? max(260, geometry.size.height) : min(400, max(180, geometry.size.height * 0.45)))
                            VStack(spacing: 18) { content }
                                .multilineTextAlignment(.center)
                                .controlSize(.large).buttonBorderShape(.capsule)
                                .padding(.horizontal, 24)
                                .padding(.vertical, 30)
                                .frame(maxWidth: 450)
                                .frame(maxWidth: .infinity)
                        }
                        .frame(maxWidth: .infinity, minHeight: geometry.size.height)
                    }
                    .scrollBounceBehavior(.basedOnSize)
                }
                .overlay(alignment: .topTrailing) {
                    if model.phase == .selection {
                        Button { settings = true } label: {
                            Image(systemName: "gearshape").frame(width: 44, height: 44)
                                .foregroundStyle(.primary).background(.regularMaterial, in: Circle())
                        }
                        .accessibilityLabel("Einstellungen").accessibilityIdentifier("settings")
                        .padding(12)
                    }
                }
                .sheet(isPresented: $settings) { SettingsView(signedIn: false) }
            }
        }
    }

    private var wordmarkView: some View {
        GeometryReader { frameGeometry in
            let width = frameGeometry.size.width
            let height = frameGeometry.size.height
            ZStack {
                Image("MorningLight").resizable().scaledToFill()
                    .frame(width: width, height: height).clipped()
                    .mask(LinearGradient(stops: [
                        .init(color: .clear, location: 0), .init(color: .black.opacity(0.35), location: 0.31),
                        .init(color: .black, location: 0.61), .init(color: .black, location: 0.78),
                        .init(color: .clear, location: 1)
                    ], startPoint: .top, endPoint: .bottom))
                Wordmark(width: min(212, width * 0.54)).offset(y: -height * 0.15)
            }
        }
    }

    @ViewBuilder private var content: some View {
        switch model.phase {
        case .selection:
            title("Willkommen bei MITTE")
            Text("Melde dich mit deinem Konto auf mitte.de an, um deinen Arbeitsbereich zu öffnen.")
                .foregroundStyle(.secondary)
            Button {
                Task { await model.signIn() }
            } label: {
                Label("Bei MITTE anmelden", systemImage: "person.crop.circle")
                    .font(.headline).frame(maxWidth: .infinity, minHeight: 28)
            }
            .buttonStyle(.borderedProminent).accessibilityIdentifier("sign-in")
            .disabled(!ServiceTarget.enabled)
        case .locked:
            title("Update erforderlich")
            Text("Aktualisiere MITTE, um deinen Arbeitsbereich wieder zu öffnen.")
            if let version = model.version {
                Text("Neue Version \(version.latestVersion)").font(.subheadline)
                Link("Jetzt aktualisieren", destination: version.updateUrl).buttonStyle(.borderedProminent)
            }
            again
        case .consent, .outage:
            if model.phase == .consent {
                title("Einwilligung erforderlich")
                Text(ServiceError(status: 412).localizedDescription)
            } else {
                title("Verbindung prüfen")
                Text("Deine Anmeldung oder die App-Version konnte nicht geprüft werden. Dein Arbeitsbereich bleibt geschützt.")
            }
            again
            if ServiceTarget.enabled, let url = URL(string: ServiceTarget.origin + "/os/") {
                Link("MITTE im Browser öffnen", destination: url)
            }
        default: EmptyView()
        }
    }

    private func title(_ text: String) -> some View {
        Text(text).font(.system(.largeTitle, design: .serif, weight: .medium)).accessibilityAddTraits(.isHeader)
    }

    @ViewBuilder private var again: some View {
        Button("Erneut prüfen") { Task { await model.check() } }.buttonStyle(.bordered)
        Button("Abmelden") { Task { await model.signOut() } }
    }
}

struct Workspace: View {
    @EnvironmentObject var model: MitteModel
    @Environment(\.accessibilityReduceMotion) var reduceMotion
    @GestureState private var dragged: CGFloat = 0
    @State private var settings = false

    var body: some View {
        GeometryReader { geometry in
            let width = min(370, geometry.size.width * 0.84)
            let x = min(width, max(0, (model.menu ? width : 0) + dragged))
            ZStack(alignment: .leading) {
                mainContent
                    .accessibilityHidden(model.menu)
                    .overlay {
                        if x > 0 {
                            Color.black.opacity(0.21 * x / max(width, 1))
                                .ignoresSafeArea()
                                .onTapGesture { model.menu = false }
                                .accessibilityHidden(true)
                        }
                    }
                    .offset(x: x)
                SideMenu(settings: $settings)
                    .frame(width: width)
                    .background(Color.paper.ignoresSafeArea())
                    .offset(x: x - width)
                    .accessibilityHidden(!model.menu)
                    .allowsHitTesting(model.menu)
            }
            .animation(reduceMotion ? nil : .snappy(duration: 0.26), value: model.menu)
            .simultaneousGesture(DragGesture(minimumDistance: 13).updating($dragged) { value, offsetState, _ in
                guard model.menu || (value.startLocation.x < 28 && (model.routePaths[model.tab] ?? []).isEmpty),
                      abs(value.translation.width) > abs(value.translation.height) else { return }
                offsetState = value.translation.width
            }.onEnded { value in
                guard model.menu || (value.startLocation.x < 28 && (model.routePaths[model.tab] ?? []).isEmpty),
                      abs(value.translation.width) > abs(value.translation.height) else { return }
                let step = value.predictedEndTranslation.width
                withAnimation(reduceMotion ? nil : .snappy(duration: 0.22)) {
                    model.menu = model.menu ? step > -width / 3 : step > width / 3
                }
            })
        }
        .sheet(isPresented: $settings) { SettingsView(signedIn: true) }
        .modifier(CallReceiver())
        .alert("Update verfügbar", isPresented: $model.updateNotice) {
            if let url = model.version?.updateUrl { Link("Aktualisieren", destination: url) }
            Button("Später", role: .cancel) { model.later() }
        } message: { Text("Du kannst MITTE weiter nutzen und das Update später installieren.") }
        .task {
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(60)) } catch { break }
                await model.reload()
            }
        }
    }

    private var mainContent: some View {
        TabView(selection: $model.tab) {
            ForEach(Area.tabs.dropLast(), id: \.self) { area in
                Tab(area.title, systemImage: area.symbol, value: area) { stack(area) }
                    .badge(area == .messages ? model.start["ungelesen"].integer : 0)
            }
            Tab("Suche", systemImage: "magnifyingglass", value: Area.search, role: .search) {
                stack(.search)
            }
        }
    }

    private func stack(_ area: Area) -> some View {
        AreaNavigation(area: area) {
            AreaView(destination: Destination(area))
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) {
                        Button { model.openMenu() } label: {
                            PersonImage(name: model.me.name, size: 34, photo: model.me["foto"].text)
                        }
                        .accessibilityLabel("Seitenmenü öffnen").accessibilityIdentifier("side-menu")
                    }
                    ToolbarItem(placement: .principal) { Wordmark() }
                    ToolbarItem(placement: .topBarTrailing) {
                        Button { model.show(Destination(.notices)) } label: {
                            Image(systemName: "bell").foregroundStyle(.primary)
                                .overlay(alignment: .topTrailing) {
                                    if !model.start["hinweise"].list.isEmpty {
                                        Circle().fill(Color.brandAccent).frame(width: 8, height: 8)
                                    }
                                }
                        }.accessibilityLabel("Posteingang")
                    }
                }
        }
    }
}
