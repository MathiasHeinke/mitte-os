import SwiftUI

struct Startseite: View {
    @EnvironmentObject private var modell: MitteModell
    @Environment(\.accessibilityReduceTransparency) private var undurchsichtig
    @Environment(\.colorScheme) private var schema

    private var begruessung: String {
        switch Calendar.current.component(.hour, from: Date()) {
        case 5..<11: "Guten Morgen"
        case 11..<18: "Guten Tag"
        default: "Guten Abend"
        }
    }

    private var vorname: String {
        modell.ich.name.split(separator: " ").first.map(String.init) ?? modell.ich.name
    }

    var body: some View {
        let start = modell.start
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                begruessungsbild
                let hinweise = start["hinweise"].liste
                VStack(spacing: 0) {
                    link("Posteingang", hinweise.count, .hinweise)
                    if hinweise.isEmpty {
                        Leer(text: "Du bist auf dem Laufenden.", symbol: "checkmark.circle")
                    }
                    ForEach(hinweise.prefix(2), id: \.kennung) { hinweis in
                        HinweisZeile(hinweis: hinweis)
                    }
                }
                let eigene = start["aufgaben"].liste
                VStack(spacing: 0) {
                    link("Meine Aufgaben", eigene.count, .aufgaben)
                    if eigene.isEmpty { Leer(text: "Keine offenen Aufgaben", symbol: "checkmark.circle") }
                    ForEach(eigene.prefix(3), id: \.id) { aufgabe in
                        AufgabenZeile(aufgabe: aufgabe, kurz: true)
                    }
                }
                if !start["abstimmungen"].liste.isEmpty {
                    VStack(spacing: 4) {
                        link("Abstimmungen", start["abstimmungen"].liste.count, .abstimmungen)
                        ForEach(start["abstimmungen"].liste, id: \.id) { frage in
                            NavigationLink(value: Ziel(.diskussionen, frage.id)) {
                                Label(frage.titel, systemImage: "chart.bar.fill")
                                    .font(.body.weight(.medium))
                                    .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                            }
                        }
                    }
                }
            }
            .padding(.horizontal, 22)
            .padding(.bottom, 35)
        }
        .refreshable { await modell.neuLaden() }
        .task(id: modell.aktualisierung) {
            if !modell.istDemo && modell.aktualisierung > 0 { await modell.neuLaden() }
        }
    }

    private var begruessungsbild: some View {
        let heute = Date.now.formatted(.dateTime.locale(Locale(identifier: "de_DE")).weekday(.wide).day().month(.wide))
        return VStack(alignment: .leading, spacing: 9) {
            Text(heute).font(.subheadline.weight(.medium)).foregroundStyle(.secondary)
            (Text(begruessung + ", ") + Text(vorname + ".").italic())
                .font(.system(.largeTitle, design: .serif, weight: .medium))
                .kerning(-1.3).accessibilityAddTraits(.isHeader)
            Color.clear.frame(height: 92)
            if let termin = modell.start["termine"].liste.first {
                NavigationLink(value: Ziel(.termine, termin.id)) {
                    TerminZeile(termin: termin)
                        .padding(15)
                        .background {
                            if undurchsichtig { Color.papier }
                            else { Rectangle().fill(.regularMaterial) }
                        }
                        .clipShape(RoundedRectangle(cornerRadius: 24))
                        .overlay { RoundedRectangle(cornerRadius: 24).stroke(.white.opacity(0.55), lineWidth: 0.9) }
                        .shadow(color: .black.opacity(0.06), radius: 11, y: 6)
                }
                .buttonStyle(.plain)
            } else {
                Color.clear.frame(height: 36)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 14)
        .background {
            GeometryReader { geo in
                Image("Morgenlicht").resizable().scaledToFill()
                    .frame(width: geo.size.width + 44, height: geo.size.height + 18)
                    .clipped()
                    .opacity(schema == .dark ? 0.66 : 1)
                    .mask(LinearGradient(stops: [
                        .init(color: .clear, location: 0.03), .init(color: .black.opacity(0.08), location: 0.24),
                        .init(color: .black, location: 0.53), .init(color: .black, location: 0.74),
                        .init(color: .clear, location: 1)
                    ], startPoint: .top, endPoint: .bottom))
                    .offset(x: -22)
                    .accessibilityHidden(true)
            }
        }
    }

    private func link(_ titel: String, _ anzahl: Int, _ bereich: Bereich) -> some View {
        NavigationLink(value: Ziel(bereich, bereich == .aufgaben ? "meine" : "")) {
            HStack(spacing: 7) {
                Text(titel).font(.title3.weight(.semibold))
                Text("\(anzahl)").font(.subheadline).foregroundStyle(.secondary)
                Spacer()
                Image(systemName: "chevron.right").font(.footnote.weight(.medium)).foregroundStyle(.secondary)
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

struct Posteingang: View {
    @EnvironmentObject private var modell: MitteModell
    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                SeitenTitel("Posteingang").padding(.bottom, 18)
                if modell.start["hinweise"].liste.isEmpty { Leer(text: "Keine neuen Hinweise") }
                ForEach(modell.start["hinweise"].liste, id: \.kennung) { hinweis in
                    HinweisZeile(hinweis: hinweis)
                }
            }.padding(.horizontal, 22)
        }
        .refreshable { await modell.neuLaden() }
    }
}

private struct HinweisZeile: View {
    let hinweis: JSON
    @EnvironmentObject private var modell: MitteModell
    @State private var liest = false
    private var ziel: Ziel? {
        let teile = hinweis["ziel"].text.prefix { $0 != "?" }.split(separator: "/")
        let id = teile.last.map(String.init) ?? ""
        switch teile.first {
        case "frage": return Ziel(.diskussionen, id)
        case "aufgabe": return Ziel(.aufgaben, id)
        case "projekt": return Ziel(.projekte, id)
        case "wissen": return Ziel(.dokumentation, id)
        case "entscheidung": return Ziel(.entscheidungen, id)
        case "nachrichten": return Ziel(.nachrichten)
        case "termine": return Ziel(.termine, id)
        default: return hinweis["art"].text == "direkt" ? Ziel(.nachrichten) : nil
        }
    }

    var body: some View {
        HStack(spacing: 4) {
            if let ziel {
                Button {
                    alsGelesen()
                    modell.zeige(ziel)
                } label: { inhalt }.buttonStyle(.plain)
            } else {
                inhalt
            }
            Button { alsGelesen() } label: {
                Image(systemName: "checkmark.circle")
                    .foregroundStyle(.secondary)
                    .frame(width: 44, height: 44)
            }
            .disabled(liest)
            .accessibilityLabel("Als gelesen markieren")
            .accessibilityIdentifier("hinweis-gelesen-" + hinweis.id)
        }
        Divider()
    }

    private func alsGelesen() {
        guard !liest, !hinweis.id.isEmpty, modell.phase == .bereit else { return }
        liest = true
        let demo = modell.istDemo
        let konto = modell.ich.id
        Task {
            defer { liest = false }
            guard modell.istDemo == demo, modell.ich.id == konto else { return }
            do {
                try await modell.senden("home/read", ["id": .string(hinweis.id)], methode: "PUT")
                if !demo { await modell.neuLaden() }
            } catch { modell.melden(error) }
        }
    }

    private var inhalt: some View {
        HStack(spacing: 12) {
            Image(systemName: hinweis["art"].text == "erwaehnung" ? "at" : ziel?.bereich.symbol ?? "bell")
                .font(.body).foregroundStyle(.secondary)
                .frame(width: 40, height: 40).background(Color.feineLinie, in: Circle())
            Text(hinweis["betreff"].text).font(.body.weight(.medium)).frame(maxWidth: .infinity, alignment: .leading)
            if hinweis["zeit"].zahl > 0 {
                Text(hinweis.zeitpunkt, style: .relative).font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 12).contentShape(Rectangle())
    }
}
