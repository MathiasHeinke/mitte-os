import SwiftUI

struct Seitenmenue: View {
    @EnvironmentObject private var modell: MitteModell
    @Binding var einstellungen: Bool
    @State private var beenden = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    PersonenBild(name: modell.ich.name, groesse: 58, foto: modell.ich["foto"].text)
                    Spacer()
                    Button { modell.menue = false; einstellungen = true } label: {
                        Image(systemName: "gearshape").frame(width: 44, height: 44)
                    }.accessibilityLabel("Einstellungen").accessibilityIdentifier("einstellungen")
                    Button { modell.menue = false } label: {
                        Image(systemName: "xmark").frame(width: 44, height: 44).background(.regularMaterial, in: Circle())
                    }.accessibilityLabel("Schließen")
                }
                Button { modell.zeige(Ziel(.profil)) } label: {
                    VStack(alignment: .leading, spacing: 5) {
                        Text(modell.ich.name).font(.system(.title, design: .serif, weight: .medium))
                        Text("Mein Profil")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                eintrag(.online)
                gruppe([.termine, .abstimmungen, .entscheidungen, .projekte, .dokumentation])
                gruppe([.mitglieder, .teams, .mithelfen, .roadmap])
                Divider()
                Button { modell.menue = false; einstellungen = true } label: {
                    Label("Einstellungen", systemImage: "gearshape").frame(minHeight: 44)
                }
                Button { beenden = true } label: {
                    Label("Abmelden", systemImage: "rectangle.portrait.and.arrow.right")
                        .foregroundStyle(Color.akzent).frame(minHeight: 44)
                }
                .confirmationDialog("Auf diesem iPhone abmelden?", isPresented: $beenden, titleVisibility: .visible) {
                    Button("Abmelden", role: .destructive) {
                        Task { await modell.abmelden() }
                    }
                    Button("Abbrechen", role: .cancel) {}
                } message: { Text("Lokale Entwürfe werden entfernt.") }
                Text("MITTE \(modell.appVersion) · Build \(modell.build)")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            .font(.body.weight(.medium)).buttonStyle(.plain)
            .padding(.horizontal, 24).padding(.vertical, 16)
            .background(alignment: .top) {
                Image("Morgenlicht").resizable().scaledToFill().frame(height: 182).clipped()
                    .mask(LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom))
                    .opacity(0.69).accessibilityHidden(true)
            }
        }
        .accessibilityAction(.escape) { modell.menue = false }
    }

    private func eintrag(_ bereich: Bereich) -> some View {
        Button { modell.zeige(Ziel(bereich)) } label: {
            HStack(spacing: 15) {
                Image(systemName: bereich.symbol).frame(width: 28)
                    .foregroundStyle(bereich == .online ? Color.green : Color.primary)
                Text(bereich.titel)
                Spacer()
            }.frame(minHeight: 46).contentShape(Rectangle())
        }
    }

    private func gruppe(_ liste: [Bereich]) -> some View {
        VStack(spacing: 2) {
            Divider().padding(.bottom, 7)
            ForEach(liste) { bereich in eintrag(bereich) }
        }
    }
}

struct Einstellungen: View {
    @EnvironmentObject private var modell: MitteModell
    @Environment(\.dismiss) private var schliessen
    let angemeldet: Bool

    var body: some View {
        NavigationStack {
            List {
                Section {
                    NavigationLink { AppSymbolAuswahl() } label: {
                        Label("App-Symbol", systemImage: "app.dashed")
                    }
                    .accessibilityIdentifier("symbol-auswahl")
                    if angemeldet {
                        NavigationLink { Geraete() } label: {
                            Label("Angemeldete Geräte", systemImage: "iphone")
                        }
                    }
                } footer: {
                    Text("MITTE \(modell.appVersion) · Build \(modell.build)")
                }
            }
            .scrollContentBackground(.hidden).background(Color.papier.ignoresSafeArea())
            .navigationTitle("Einstellungen")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { schliessen() } } }
        }
        .preferredColorScheme(.light)
    }
}

private struct Geraete: View {
    @EnvironmentObject private var modell: MitteModell
    @Environment(\.dismiss) var schliessen
    @State private var liste = [JSON]()
    @State private var auswahl: JSON?
    @State private var laedt = false

    var body: some View {
        List(liste, id: \.id) { geraet in
            VStack(alignment: .leading, spacing: 7) {
                Label(geraet["current"].bool ? "Dieses iPhone" : "Anderes iPhone", systemImage: "iphone")
                if let datum = try? Date.ISO8601FormatStyle(includingFractionalSeconds: true).parse(geraet["lastSeen"].text) {
                    Text("Zuletzt aktiv am \(datum.formatted())").font(.footnote).foregroundStyle(.secondary)
                }
                Button("Sitzung beenden", role: .destructive) { auswahl = geraet }.disabled(laedt)
            }.padding(.vertical, 5)
        }
        .overlay { if laedt { ProgressView() } }
        .navigationTitle("Angemeldete Geräte")
        .confirmationDialog("Diese Sitzung wirklich beenden?", isPresented: Binding(get: { auswahl != nil },
            set: { if !$0 { auswahl = nil } }), titleVisibility: .visible, presenting: auswahl) { geraet in
            Button("Beenden", role: .destructive) {
                Task {
                    if geraet["current"].bool {
                        schliessen()
                        await modell.abmelden()
                    } else { await laden(widerruf: geraet.id) }
                }
            }
        }
        .scrollContentBackground(.hidden).background(Color.papier.ignoresSafeArea())
        .task { await laden() }
    }

    private func laden(widerruf: String? = nil) async {
        laedt = true
        defer { laedt = false }
        do {
            if let id = widerruf { try await modell.senden("auth/devices/\(id)/revoke", [:]) }
            liste = try await modell.laden("auth/devices")["devices"].liste
        } catch { schliessen(); modell.melden(error) }
    }
}
