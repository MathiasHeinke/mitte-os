import SwiftUI

@main
struct MitteApp: App {
    @StateObject private var modell = MitteModell()
    @Environment(\.scenePhase) private var szene

    @State private var hintergrund = false
    @State private var schutz = Sichtschutz()

    var body: some Scene {
        WindowGroup {
            ZStack {
                Einstieg()
                if szene != .active {
                    Color.papier.ignoresSafeArea()
                    Wortmarke()
                }
            }
            .environmentObject(modell)
            .tint(.akzent)
            .task { await modell.vorbereiten() }
            .onOpenURL { modell.oeffnen($0) }
            .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { aktivitaet in
                if let url = aktivitaet.webpageURL { modell.oeffnen(url) }
            }
            .onChange(of: szene) { _, neu in
                if neu == .background { hintergrund = true }
                guard neu == .active else { schutz.zeigen(); return }
                if hintergrund && [.bereit, .gesperrt, .stoerung].contains(modell.phase) && !modell.istDemo {
                    Task {
                        await modell.pruefen(unterSichtschutz: true)
                        if szene == .active { schutz.ausblenden() }
                    }
                } else { schutz.ausblenden() }
                hintergrund = false
            }
            .alert("MITTE", isPresented: Binding(get: { modell.hinweis != nil }, set: { if !$0 { modell.hinweis = nil } })) {
                Button("OK") { modell.hinweis = nil }
            } message: { Text(modell.hinweis ?? "") }
        }
    }
}

extension Color {
    static let akzent = Color(uiColor: UIColor { merkmale in
        merkmale.userInterfaceStyle == .dark
            ? UIColor(red: 1, green: 0.62, blue: 0.37, alpha: 1)
            : UIColor(red: 0.73, green: 0.21, blue: 0.11, alpha: 1)
    })
}

struct Wortmarke: View {
    @Environment(\.colorScheme) var farbe
    var breite: CGFloat = 120
    var body: some View {
        Image(farbe == .dark ? "WortmarkeDunkel" : "Wortmarke")
            .resizable().scaledToFit().frame(width: breite)
            .accessibilityLabel("MITTE")
    }
}

private struct Einstieg: View {
    @EnvironmentObject var modell: MitteModell
    @State private var bestaetigen = false

    var body: some View {
        ZStack {
            Color.papier.ignoresSafeArea()
            switch modell.phase {
            case .bereit: Arbeitsbereich()
            case .pruefung, .anmeldung:
                ProgressView(modell.phase == .anmeldung ? "Anmelden …" : "Version prüfen …")
            case .auswahl, .gesperrt, .stoerung:
                ScrollView {
                    VStack(spacing: 17) {
                        wortbild
                        switch modell.phase {
                        case .auswahl:
                            titel("Willkommen bei MITTE")
                            Text(Dienstziel.freigegeben ? "Entdecke den Arbeitsbereich mit Beispieldaten oder melde dich mit deinem Konto an." : "Lerne MITTE mit erfundenen Aufgaben, Gesprächen und Terminen kennen.")
                                .foregroundStyle(.secondary)
                            Button("Testdaten ausprobieren") { modell.demoStarten() }
                                .buttonStyle(.borderedProminent).accessibilityIdentifier("testdaten")
                            if Dienstziel.freigegeben {
                                Button(Dienstziel.live ? "Mit Live-Daten anmelden" : "Am Testdienst anmelden") { bestaetigen = true }
                                    .buttonStyle(.bordered).accessibilityIdentifier("live")
                            }
                            Text("Testdaten bleiben auf diesem iPhone und werden beim Verlassen zurückgesetzt.")
                                .font(.footnote).foregroundStyle(.secondary)
                        case .gesperrt:
                            titel("Update erforderlich")
                            Text("Aktualisiere MITTE, um deinen Arbeitsbereich wieder zu öffnen.")
                            if modell.istDemo {
                                Button("Update simulieren") { modell.demoVersion(.aktuell) }.buttonStyle(.borderedProminent)
                                    .accessibilityIdentifier("update-zuruecknehmen")
                            } else if let url = modell.version?.updateUrl {
                                if let version = modell.version {
                                    Text("Neue Version \(version.latestVersion)").font(.subheadline)
                                }
                                Link("Jetzt aktualisieren", destination: url).buttonStyle(.borderedProminent)
                            }
                            erneut
                        case .stoerung:
                            titel("Verbindung prüfen")
                            Text("Der Dienst konnte den App-Stand oder deine Anmeldung nicht prüfen. Dein Arbeitsbereich bleibt geschützt.")
                            erneut
                        default: EmptyView()
                        }
                    }
                    .font(.body)
                    .controlSize(.large).buttonBorderShape(.capsule)
                    .multilineTextAlignment(.center).padding(.horizontal, 27).padding(.bottom, 30)
                }
                .ignoresSafeArea(edges: .top)
            }
        }
        .confirmationDialog("Mit \(Dienstziel.host) verbinden?", isPresented: $bestaetigen, titleVisibility: .visible) {
            Button(Dienstziel.live ? "Live-Anmeldung starten" : "Testanmeldung starten") { Task { await modell.liveStarten() } }
            Button("Abbrechen", role: .cancel) {}
        } message: {
            Text(Dienstziel.live ? "Du verwendest das echte MITTE OS. Änderungen, Nachrichten und Einladungen erreichen echte Mitglieder." : "Melde dich nur mit einem Testkonto an. Änderungen sind für die übrigen Testkonten sichtbar.")
        }
    }

    private var wortbild: some View {
        ZStack(alignment: .top) {
            Image("Morgenlicht").resizable().scaledToFill().frame(height: 320)
                .containerRelativeFrame(.horizontal).clipped()
                .mask(LinearGradient(colors: [.clear, .black.opacity(0.35), .black, .black, .clear],
                                     startPoint: .top, endPoint: .bottom))
            Wortmarke(breite: 190).padding(.top, 104)
        }
        .padding(.horizontal, -27).accessibilityHidden(true)
    }

    private func titel(_ text: String) -> some View {
        Text(text).font(.system(.largeTitle, design: .serif, weight: .medium))
    }

    @ViewBuilder private var erneut: some View {
        if !modell.istDemo {
            Button("Erneut prüfen") { Task { await modell.pruefen() } }.buttonStyle(.bordered)
        }
        Button(modell.istDemo ? "Testdaten verlassen" : "Abmelden") { Task { await modell.abmelden() } }
    }
}

struct Arbeitsbereich: View {
    @EnvironmentObject var modell: MitteModell
    @Environment(\.accessibilityReduceMotion) var ohneBewegung
    @GestureState private var gezogen: CGFloat = 0
    @State private var geraete = false

    var body: some View {
        GeometryReader { geo in
            let breite = min(370, geo.size.width * 0.84)
            let x = min(breite, max(0, (modell.menue ? breite : 0) + gezogen))
            ZStack(alignment: .leading) {
                hauptinhalt
                    .accessibilityHidden(modell.menue)
                    .overlay {
                        if x > 0 {
                            Color.black.opacity(0.21 * x / breite)
                                .ignoresSafeArea()
                                .onTapGesture { modell.menue = false }
                                .accessibilityHidden(true)
                        }
                    }
                    .offset(x: x)
                Seitenmenue(geraete: $geraete)
                    .frame(width: breite)
                    .background(Color.papier.ignoresSafeArea())
                    .offset(x: x - breite)
                    .accessibilityHidden(!modell.menue)
                    .allowsHitTesting(modell.menue)
            }
            .animation(ohneBewegung ? nil : .snappy(duration: 0.26), value: modell.menue)
            .simultaneousGesture(DragGesture(minimumDistance: 13).updating($gezogen) { wert, strecke, _ in
                guard modell.menue || (wert.startLocation.x < 28 && (modell.wege[modell.tab] ?? []).isEmpty),
                      abs(wert.translation.width) > abs(wert.translation.height) else { return }
                strecke = wert.translation.width
            }.onEnded { wert in
                guard modell.menue || (wert.startLocation.x < 28 && (modell.wege[modell.tab] ?? []).isEmpty),
                      abs(wert.translation.width) > abs(wert.translation.height) else { return }
                let schritt = wert.predictedEndTranslation.width
                withAnimation(ohneBewegung ? nil : .snappy(duration: 0.22)) {
                    modell.menue = modell.menue ? schritt > -breite / 3 : schritt > breite / 3
                }
            })
        }
        .sheet(isPresented: $geraete) { Geraete() }
        .modifier(AnrufEmpfang())
        .alert("Update verfügbar", isPresented: $modell.updateHinweis) {
            if let url = modell.version?.updateUrl, !modell.istDemo { Link("Aktualisieren", destination: url) }
            Button("Später", role: .cancel) { modell.spaeter() }
        } message: { Text("Du kannst MITTE weiter nutzen und das Update später installieren.") }
        .task {
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(60)) } catch { break }
                await modell.neuLaden()
            }
        }
    }

    private var hauptinhalt: some View {
        TabView(selection: $modell.tab) {
            ForEach(Bereich.tabs.dropLast(), id: \.self) { bereich in
                Tab(bereich.titel, systemImage: bereich.symbol, value: bereich) { stapel(bereich) }
                    .badge(bereich == .nachrichten ? modell.start["ungelesen"].zahl : 0)
            }
            Tab("Suche", systemImage: "magnifyingglass", value: Bereich.suche, role: .search) {
                stapel(.suche)
            }
        }
    }

    private func stapel(_ bereich: Bereich) -> some View {
        NavigationStack(path: Binding(get: { modell.wege[bereich] ?? [] }, set: { modell.wege[bereich] = $0 })) {
            BereichAnsicht(ziel: Ziel(bereich))
                .navigationDestination(for: Ziel.self) { BereichAnsicht(ziel: $0) }
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) {
                        Button { modell.menueOeffnen() } label: {
                            PersonenBild(name: modell.ich.name, groesse: 34, foto: modell.ich["foto"].text)
                        }
                        .accessibilityLabel("Seitenmenü öffnen").accessibilityIdentifier("seitenmenue")
                    }
                    ToolbarItem(placement: .principal) { Wortmarke() }
                    ToolbarItem(placement: .topBarTrailing) {
                        Button { modell.zeige(Ziel(.hinweise)) } label: {
                            Image(systemName: "bell").foregroundStyle(.primary)
                                .overlay(alignment: .topTrailing) {
                                    if !modell.start["hinweise"].liste.isEmpty {
                                        Circle().fill(Color.akzent).frame(width: 8, height: 8)
                                    }
                                }
                        }.accessibilityLabel("Posteingang")
                    }
                }
                .safeAreaInset(edge: .top, spacing: 0) {
                    if modell.istDemo || !Dienstziel.live {
                        Text(modell.istDemo ? "Testdaten · nur auf diesem Gerät" : "Testdienst · " + Dienstziel.host)
                            .font(.caption2.weight(.medium)).frame(maxWidth: .infinity).padding(.vertical, 3)
                            .foregroundStyle(.secondary).background(Color.papier)
                    }
                }
        }
    }
}
