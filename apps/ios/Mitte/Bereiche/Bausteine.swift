import SwiftUI

struct BereichAnsicht: View {
    let ziel: Ziel

    @ViewBuilder var body: some View {
        Group {
            switch ziel.bereich {
            case .start:
                Startseite()
            case .hinweise:
                Posteingang()
            case .aufgaben, .roadmap, .mithelfen:
                if ziel.id.isEmpty || ziel.id == "meine" || ziel.bereich == .roadmap {
                    AufgabenListe(bereich: ziel.bereich, meine: ziel.id == "meine",
                                  projekt: ziel.bereich == .roadmap ? ziel.id : "")
                }
                else { AufgabenDetail(id: ziel.id) }
            case .diskussionen, .abstimmungen:
                if ziel.id.isEmpty { FragenListe(umfragen: ziel.bereich == .abstimmungen) }
                else { FragenDetail(id: ziel.id) }
            case .nachrichten:
                Nachrichten(id: ziel.id)
            case .termine:
                if ziel.id.isEmpty { Termine() }
                else { TerminDetail(id: ziel.id) }
            case .suche:
                Suche()
            case .projekte, .teams, .entscheidungen, .dokumentation, .mitglieder, .online, .profil:
                Verzeichnis(ziel: ziel)
            }
        }
        .frame(maxWidth: ziel.bereich == .start ? 1080 : 780)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.papier.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
    }
}

extension Color {
    static let papier = Color(red: 0.987, green: 0.983, blue: 0.97)
    static let feineLinie = Color.primary.opacity(0.10)
}

extension String {
    var getrimmt: String { trimmingCharacters(in: .whitespacesAndNewlines) }
    var urlTeil: String {
        addingPercentEncoding(withAllowedCharacters: CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-._~"))) ?? ""
    }
}

extension JSON {
    var name: String { self["name"].text }
    var titel: String { self["titel"].text }
    var inhalt: String { self["inhalt"].text }
    var zeitpunkt: Date { Date(timeIntervalSince1970: Double(self["zeit"].zahl) / 1000) }
    var kennung: String { id.isEmpty ? String(self["id"].zahl) : id }
    var eintraege: [JSON] { self["eintraege"].liste }
}

struct SeitenTitel: View {
    let titel: String
    var anlegen: (() -> Void)? = nil
    @Environment(\.seitenmass) private var masse
    @Environment(\.dynamicTypeSize) private var schrift

    init(_ titel: String, anlegen: (() -> Void)? = nil) {
        self.titel = titel
        self.anlegen = anlegen
    }

    var body: some View {
        let anordnung = schrift.isAccessibilitySize && anlegen != nil
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
            : AnyLayout(HStackLayout(spacing: 10))
        anordnung {
            Text(titel)
                .font(.system(masse.flach || masse.eng ? .title : .largeTitle, design: .serif, weight: .medium))
                .fixedSize(horizontal: false, vertical: true)
                .kerning(-0.9)
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityAddTraits(.isHeader)
            if let anlegen {
                Button(action: anlegen) {
                    Image(systemName: "plus").font(.title3)
                        .foregroundStyle(Color.papier)
                        .frame(width: 40, height: 40)
                        .background(Color.primary, in: Circle())
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Neu erstellen").accessibilityIdentifier("neu-erstellen")
            }
        }
        .padding(.top, masse.flach ? 4 : 12)
    }
}

struct PersonenBild: View {
    let name: String
    var groesse: CGFloat = 38
    var foto: String = ""
    @EnvironmentObject private var modell: MitteModell
    @State private var bild: UIImage?

    var body: some View {
        let farben: [Color] = [.orange, .teal, .pink, .indigo, .brown, .green, .blue]
        let farbe = farben[name.utf8.reduce(0) { ($0 + Int($1)) % farben.count }]
        ZStack {
            Circle().fill(farbe.opacity(0.19))
            if let bild {
                Image(uiImage: bild).resizable().scaledToFill()
            } else if name.isEmpty {
                Image(systemName: "person").foregroundStyle(.secondary)
            } else {
                Text(name.split(separator: " ").prefix(2).compactMap(\.first).map(String.init).joined())
                    .font(.system(size: groesse * 0.38, weight: .semibold))
            }
        }
        .frame(width: groesse, height: groesse)
        .clipShape(Circle())
        .accessibilityHidden(true)
        .task(id: foto) {
            bild = nil
            if !foto.isEmpty, let daten = try? await modell.bild(foto), !Task.isCancelled {
                bild = UIImage(data: daten)
            }
        }
    }
}

struct Leer: View {
    var text: String
    var symbol: String = "tray"
    var body: some View {
        Label(text, systemImage: symbol)
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity, minHeight: 100)
            .multilineTextAlignment(.center)
    }
}

struct HinweisFeld: View {
    let text: String
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 9) {
            Image(systemName: "info.circle").foregroundStyle(.tint)
            Text(text).font(.subheadline)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(15)
        .background(Color.accentColor.opacity(0.08), in: RoundedRectangle(cornerRadius: 16))
    }
}

struct Wiederholen: View {
    let fehler: String
    var laden: () async -> Void
    var body: some View {
        VStack(spacing: 14) {
            Text(fehler).foregroundStyle(.secondary).multilineTextAlignment(.center)
            Button("Erneut versuchen") { Task { await laden() } }.buttonStyle(.bordered)
        }
        .frame(maxWidth: .infinity, minHeight: 150)
        .padding()
    }
}

// Solange der Pfad gleich bleibt, behalten Formulare und Detailansichten ihren Zustand.
// Bei einem Rechteentzug dürfen auch zuvor sichtbare Inhalte nicht stehen bleiben.
struct DienstAnsicht<Inhalt: View>: View {
    @EnvironmentObject private var modell: MitteModell
    @Environment(\.scenePhase) private var phase
    let pfad: String
    var seiten: Bool
    var verfolgen: Bool
    var inhalt: (JSON) -> Inhalt
    @State private var antwort: JSON?
    @State private var fuer = ""
    @State private var fehler: String?
    @State private var nachladen = false
    @State private var anfrage = UUID()

    init(_ pfad: String, seiten: Bool = false, verfolgen: Bool = true, @ViewBuilder inhalt: @escaping (JSON) -> Inhalt) {
        self.pfad = pfad
        self.seiten = seiten
        self.verfolgen = verfolgen
        self.inhalt = inhalt
    }

    var body: some View {
        Group {
            if let antwort, fuer == pfad {
                inhalt(antwort)
                    .safeAreaInset(edge: .bottom, spacing: 0) {
                        if let fehler {
                            Button { Task { await holen() } } label: {
                                Label(fehler + " · Erneut versuchen", systemImage: "arrow.clockwise")
                                    .font(.footnote).padding(10).background(.regularMaterial, in: Capsule())
                            }
                        } else if seiten && !antwort["cursor"].text.isEmpty {
                            Button("Weitere laden") { Task { await holen(weiter: true) } }
                                .buttonStyle(.bordered).disabled(nachladen)
                                .padding(4).background(.regularMaterial, in: Capsule())
                        }
                    }
                    .refreshable { await holen() }
            } else if let fehler {
                Wiederholen(fehler: fehler) { await holen() }
            } else {
                ProgressView("Wird geladen …").frame(maxWidth: .infinity, minHeight: 150)
            }
        }
        .task(id: pfad + ":" + String(verfolgen ? modell.aktualisierung : 0)) {
            await holen()
            // Auch nach einer Meldung im Web geöffnete Details neu prüfen.
            // Die bereits geladenen Listenseiten und Entwürfe bleiben erhalten.
            guard verfolgen, !seiten,
                  ["tasks/", "discussions/", "events/"].contains(where: { pfad.hasPrefix($0) }) else { return }
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
                if phase == .active && modell.phase == .bereit { await holen() }
            }
        }
    }

    @MainActor private func holen(weiter: Bool = false) async {
        let lauf = UUID()
        anfrage = lauf
        nachladen = weiter
        fehler = nil
        defer { if anfrage == lauf { nachladen = false } }
        let kurs = weiter ? antwort?["cursor"].text ?? "" : ""
        let zusatz = kurs.isEmpty ? "" : (pfad.contains("?") ? "&" : "?") + "cursor=" + kurs.urlTeil
        do {
            let daten = try await modell.laden(pfad + zusatz)
            guard !Task.isCancelled, anfrage == lauf else { return }
            if weiter, let bisher = antwort {
                var alle = daten.objekt
                var bekannt = Set(bisher.eintraege.map { $0["art"].text + $0.kennung })
                let neu = daten.eintraege.filter { bekannt.insert($0["art"].text + $0.kennung).inserted }
                alle["eintraege"] = .array(bisher.eintraege + neu)
                antwort = .object(alle)
            } else {
                antwort = daten
            }
            fuer = pfad
        } catch {
            guard !Task.isCancelled, anfrage == lauf else { return }
            if let dienst = error as? DienstFehler, [401, 403, 404].contains(dienst.status) {
                antwort = nil
            }
            fehler = error.localizedDescription
        }
    }
}

extension MitteModell {
    // Auswahlfelder müssen auch Personen und Projekte jenseits der ersten Seite anbieten.
    func auswahl(_ pfad: String) async throws -> [JSON] {
        let konto = ich.id
        var alle = [JSON]()
        var cursor = ""
        var geladen = Set<String>()
        var bekannt = Set<String>()
        repeat {
            try Task.checkCancellation()
            guard phase == .bereit, ich.id == konto else { throw CancellationError() }
            let folge = cursor.isEmpty ? "" : "&cursor=" + cursor.urlTeil
            let seite = try await laden(pfad + (pfad.contains("?") ? "&" : "?") + "limit=100" + folge)
            alle.append(contentsOf: seite.eintraege.filter { bekannt.insert($0.id).inserted })
            cursor = seite["cursor"].text
        } while !cursor.isEmpty && geladen.insert(cursor).inserted
        return alle
    }
}

// Ein Abbruch der Antwort nach erfolgreichem Schreiben darf nichts doppelt versenden.
@MainActor final class Schreibauftrag: ObservableObject {
    @Published var aktiv = false
    @Published var fehler: String?
    @Published var konflikt = false
    private(set) var unbestaetigt = false
    @discardableResult
    func senden(_ modell: MitteModell, _ pfad: String, _ inhalt: JSON, methode: String = "POST") async -> JSON? {
        guard !aktiv, modell.phase == .bereit, !Task.isCancelled else { return nil }
        unbestaetigt = false
        aktiv = true
        fehler = nil
        konflikt = false
        defer { aktiv = false }
        do {
            return try await modell.senden(pfad, inhalt, methode: methode)
        } catch {
            let status = (error as? DienstFehler)?.status
            unbestaetigt = status == nil || status == 408 || (status ?? 0) >= 500
            if status == 409 {
                konflikt = true
                fehler = "Der Eintrag hat sich geändert. Prüfe den neuen Stand, bevor du erneut speicherst."
            } else {
                fehler = error.localizedDescription
            }
            return nil
        }
    }
}

private struct SendeHinweis: ViewModifier {
    @ObservedObject var auftrag: Schreibauftrag
    func body(content: Content) -> some View {
        content.alert(auftrag.unbestaetigt ? "Bestätigung ausstehend" : "Änderung nicht übernommen", isPresented: Binding(
            get: { auftrag.fehler != nil }, set: { if !$0 { auftrag.fehler = nil } }
        )) {
            Button("OK", role: .cancel) {}
        } message: { Text(auftrag.fehler ?? "") }
    }
}

extension View {
    func meldeFehler(_ auftrag: Schreibauftrag) -> some View {
        modifier(SendeHinweis(auftrag: auftrag))
    }
}
