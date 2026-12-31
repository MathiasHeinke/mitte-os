import SwiftUI

struct SideMenu: View {
    @EnvironmentObject private var model: MitteModel
    @Binding var settings: Bool
    @State private var finish = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    PersonImage(name: model.me.name, size: 58, photo: model.me["foto"].text)
                    Spacer()
                    Button { model.menu = false; settings = true } label: {
                        Image(systemName: "gearshape").frame(width: 44, height: 44)
                    }.accessibilityLabel("Einstellungen").accessibilityIdentifier("settings")
                    Button { model.menu = false } label: {
                        Image(systemName: "xmark").frame(width: 44, height: 44).background(.regularMaterial, in: Circle())
                    }.accessibilityLabel("Schließen")
                }
                Button { model.show(Destination(.profile)) } label: {
                    VStack(alignment: .leading, spacing: 5) {
                        Text(model.me.name).font(.system(.title, design: .serif, weight: .medium))
                        Text("Mein Profil")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                entry(.online)
                group([.events, .polls, .decisions, .projects, .documentation])
                group([.members, .teams, .helpOut, .roadmap])
                Divider()
                Button { model.menu = false; settings = true } label: {
                    Label("Einstellungen", systemImage: "gearshape").frame(minHeight: 44)
                }
                Button { finish = true } label: {
                    Label("Abmelden", systemImage: "rectangle.portrait.and.arrow.right")
                        .foregroundStyle(Color.brandAccent).frame(minHeight: 44)
                }
                .confirmationDialog("Auf diesem iPhone abmelden?", isPresented: $finish, titleVisibility: .visible) {
                    Button("Abmelden", role: .destructive) {
                        Task { await model.signOut() }
                    }
                    Button("Abbrechen", role: .cancel) {}
                } message: { Text("Lokale Entwürfe werden entfernt.") }
                Text("MITTE \(model.appVersion) · Build \(model.build)")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            .font(.body.weight(.medium)).buttonStyle(.plain)
            .padding(.horizontal, 24).padding(.vertical, 16)
            .background(alignment: .top) {
                Image("MorningLight").resizable().scaledToFill().frame(height: 182).clipped()
                    .mask(LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom))
                    .opacity(0.69).accessibilityHidden(true)
            }
        }
        .accessibilityAction(.escape) { model.menu = false }
    }

    private func entry(_ area: Area) -> some View {
        Button { model.show(Destination(area)) } label: {
            HStack(spacing: 15) {
                Image(systemName: area.symbol).frame(width: 28)
                    .foregroundStyle(area == .online ? Color.green : Color.primary)
                Text(area.title)
                Spacer()
            }.frame(minHeight: 46).contentShape(Rectangle())
        }
    }

    private func group(_ list: [Area]) -> some View {
        VStack(spacing: 2) {
            Divider().padding(.bottom, 7)
            ForEach(list) { area in entry(area) }
        }
    }
}

struct SettingsView: View {
    @EnvironmentObject private var model: MitteModel
    @Environment(\.dismiss) private var close
    let signedIn: Bool

    var body: some View {
        NavigationStack {
            List {
                Section {
                    NavigationLink { AppIconPicker() } label: {
                        Label("App-Symbol", systemImage: "app.dashed")
                    }
                    .accessibilityIdentifier("icon-picker")
                    if signedIn {
                        NavigationLink { DeviceList() } label: {
                            Label("Angemeldete Geräte", systemImage: "iphone")
                        }
                    }
                } footer: {
                    Text("MITTE \(model.appVersion) · Build \(model.build)")
                }
            }
            .scrollContentBackground(.hidden).background(Color.paper.ignoresSafeArea())
            .navigationTitle("Einstellungen")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { close() } } }
        }
        .preferredColorScheme(.light)
    }
}

private struct DeviceList: View {
    @EnvironmentObject private var model: MitteModel
    @Environment(\.dismiss) var close
    @State private var list = [JSON]()
    @State private var selection: JSON?
    @State private var loading = false

    var body: some View {
        List(list, id: \.id) { device in
            VStack(alignment: .leading, spacing: 7) {
                Label(device["current"].bool ? "Dieses iPhone" : "Anderes iPhone", systemImage: "iphone")
                if let date = try? Date.ISO8601FormatStyle(includingFractionalSeconds: true).parse(device["lastSeen"].text) {
                    Text("Zuletzt aktiv am \(date.formatted())").font(.footnote).foregroundStyle(.secondary)
                }
                Button("Sitzung beenden", role: .destructive) { selection = device }.disabled(loading)
            }.padding(.vertical, 5)
        }
        .overlay { if loading { ProgressView() } }
        .navigationTitle("Angemeldete Geräte")
        .confirmationDialog("Diese Sitzung wirklich beenden?", isPresented: Binding(get: { selection != nil },
            set: { if !$0 { selection = nil } }), titleVisibility: .visible, presenting: selection) { device in
            Button("Beenden", role: .destructive) {
                Task {
                    if device["current"].bool {
                        close()
                        await model.signOut()
                    } else { await load(revocation: device.id) }
                }
            }
        }
        .scrollContentBackground(.hidden).background(Color.paper.ignoresSafeArea())
        .task { await load() }
    }

    private func load(revocation: String? = nil) async {
        loading = true
        defer { loading = false }
        do {
            if let id = revocation { try await model.send("auth/devices/\(id)/revoke", [:]) }
            list = try await model.load("auth/devices")["devices"].list
        } catch { close(); model.report(error) }
    }
}
