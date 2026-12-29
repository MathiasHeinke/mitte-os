import SwiftUI
import AuthenticationServices

@MainActor
final class MitteModell: ObservableObject {
    enum Phase: Equatable { case auswahl, pruefung, anmeldung, bereit, gesperrt, stoerung }
    @Published private(set) var phase: Phase = .auswahl
    @Published private(set) var version: Versionen?
    @Published private(set) var istDemo = false
    @Published private(set) var start: JSON = .null
    @Published private(set) var ich: JSON = .null
    @Published var aktualisierung = 0
    @Published var hinweis: String?
    @Published var updateHinweis = false
    @Published var tab: Bereich = .start
    @Published var wege: [Bereich:[Ziel]] = [:]
    @Published var menue = false
    var entwuerfe: [String:String] = [:]
    var anhaenge: [String:[Anhang]] = [:]
    private var vorgaenge = OffeneVorgaenge()
    private var test: Testbereich?
    private var live: Verbindung?
    private var wartendesZiel: Ziel?
    private var stand = UUID()
    private var prueflauf = UUID()
    private var geladen = false
    private var zurueckgestellt: Int?
    let appVersion = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0.0"
    let build = Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") ?? 0

    func vorbereiten() async {
        guard !geladen else { return }
        geladen = true
        Medienablage.leeren()
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-Beispieldaten") {
            demoStarten()
            return
        }
        #endif
        guard Dienstziel.freigegeben else { return }
        do {
            if try Schluesselbund.lesen() != nil {
                await liveStarten()
            }
        } catch { melden(error) }
    }

    func demoStarten() {
        guard phase == .auswahl else { return }
        let daten = Testbereich()
        istDemo = true
        wartendesZiel = nil
        test = daten
        ich = daten.ich
        start = daten.start
        phase = .bereit
    }

    func demoVersion(_ zustand: Versionen.Stand) {
        guard istDemo else { return }
        updateHinweis = zustand == .empfohlen
        phase = zustand == .erforderlich ? .gesperrt : .bereit
        if phase == .gesperrt {
            menue = false
            start = .null
            ich = .null
        } else if let test {
            start = test.start
            ich = test.ich
        }
    }

    func liveStarten() async {
        guard Dienstziel.freigegeben, !istDemo, phase == .auswahl else { return }
        live = Verbindung(build: build)
        await pruefen()
    }

    /// Die Inhaltsansicht wird beim Start erst nach der Prüfung erzeugt.
    /// Bei Wiederaufnahme bleibt die Navigation unter einem Sichtschutz erhalten.
    func pruefen(unterSichtschutz: Bool = false) async {
        if istDemo { return }
        guard let dienst = live, phase != .anmeldung else { return }
        let lauf = UUID()
        prueflauf = lauf
        let vorherGesperrt = phase == .gesperrt
        if !unterSichtschutz || phase != .bereit { phase = .pruefung }
        do {
            let v = try await dienst.konfiguration()
            guard prueflauf == lauf else { return }
            version = v
            let art = try v.pruefen(build)
            if art == .erforderlich { sperren(); return }
            if try Schluesselbund.lesen() == nil {
                phase = .anmeldung
                try await dienst.anmelden()
                guard prueflauf == lauf else { return }
                phase = .pruefung
            }
            if ich == .null {
                let konto = try await laden("me")
                guard prueflauf == lauf, konto["id"].zahl > 0 else { throw DienstFehler(status: 401) }
                ich = konto
            }
            let inhalt = try await laden("home")
            guard prueflauf == lauf else { return }
            start = inhalt
            phase = .bereit
            if unterSichtschutz { aktualisierung += 1 }
            updateHinweis = art == .empfohlen && zurueckgestellt != v.latestBuild
            if let ziel = wartendesZiel { wartendesZiel = nil; zeige(ziel) }
        } catch {
            guard prueflauf == lauf else { return }
            if (error as? DienstFehler)?.code == "APP_UPDATE_REQUIRED" { sperren() }
            else if phase == .anmeldung || (error as? DienstFehler)?.status == 401 {
                await abmelden()
                if (error as? ASWebAuthenticationSessionError)?.code != .canceledLogin { melden(error) }
            } else {
                phase = vorherGesperrt ? .gesperrt : .stoerung
            }
        }
    }

    func spaeter() {
        zurueckgestellt = version?.latestBuild
        updateHinweis = false
    }

    private func sperren() {
        stand = UUID()
        prueflauf = UUID()
        menue = false
        updateHinweis = false
        hinweis = nil
        live?.abbrechen()
        live = Verbindung(build: build)
        // Nur den Verweis auf die Aufgabe behalten. Nach einer Rücknahme
        // muss der Server das Detail mit den aktuellen Rechten neu liefern.
        if wartendesZiel == nil, let ziel = wege[tab]?.last, ziel.bereich == .aufgaben,
           UUID(uuidString: ziel.id) != nil { wartendesZiel = ziel }
        phase = .gesperrt
        Medienablage.leeren()
        start = .null
        ich = .null
        wege = [:]
        tab = .start
    }

    private func anfordern(_ pfad: String, _ methode: String, _ daten: JSON?, _ schluessel: String?) async throws -> Data {
        guard let dienst = live, phase == .bereit || phase == .pruefung else { throw CancellationError() }
        let alt = stand
        do {
            let ergebnis = try await dienst.senden(pfad, methode, daten, schluessel)
            guard alt == stand else { throw CancellationError() }
            return ergebnis
        } catch {
            guard alt == stand else { throw CancellationError() }
            if let fehler = error as? DienstFehler {
                if fehler.code == "APP_UPDATE_REQUIRED" {
                    sperren()
                    if let neu = try? await live?.konfiguration(), phase == .gesperrt { version = neu }
                    throw CancellationError()
                }
                if fehler.status == 401 { await abmelden() }
            }
            throw error
        }
    }

    func laden(_ pfad: String) async throws -> JSON {
        if let test {
            guard phase == .bereit else { throw CancellationError() }
            return try test.lesen(pfad)
        }
        let d = try await anfordern(pfad, "GET", nil, nil)
        return try JSONDecoder().decode(JSON.self, from: d)
    }

    @discardableResult
    func senden(_ pfad: String, _ daten: JSON, methode: String = "POST") async throws -> JSON {
        guard phase == .bereit else { throw CancellationError() }
        let ergebnis: JSON
        if let test {
            ergebnis = try test.schreiben(pfad, daten, methode, UUID().uuidString)
            start = test.start
        } else {
            let vorgang = try vorgaenge.beginnen(methode, pfad, daten)
            do {
                let d = try await anfordern(pfad, methode, daten, vorgang.schluessel)
                if d.isEmpty { ergebnis = .null }
                else { ergebnis = try JSONDecoder().decode(JSON.self, from: d) }
                vorgaenge.bestaetigen(vorgang)
            } catch let fehler as DienstFehler {
                if fehler.status < 500 && fehler.status != 408 { vorgaenge.bestaetigen(vorgang) }
                throw fehler
            }
        }
        aktualisierung += 1
        return ergebnis
    }

    func neuLaden() async {
        do { start = try await laden("home") } catch { melden(error) }
    }

    func datei(_ pfad: String) async throws -> Data {
        guard phase == .bereit else { throw CancellationError() }
        if let test { return try test.datei(pfad) }
        return try await anfordern(pfad, "GET", nil, nil)
    }

    func bild(_ id: String) async throws -> Data { try await datei("media/" + id) }

    func abmelden() async {
        let dienst = live
        stand = UUID()
        prueflauf = UUID()
        dienst?.abbrechen()
        live = nil
        test = nil
        istDemo = false
        ich = .null
        start = .null
        tab = .start
        wege = [:]
        entwuerfe.removeAll()
        anhaenge.removeAll()
        Medienablage.leeren()
        vorgaenge = OffeneVorgaenge()
        wartendesZiel = nil
        hinweis = nil
        menue = false
        version = nil
        zurueckgestellt = nil
        updateHinweis = false
        phase = .auswahl
        guard dienst != nil else { return }
        do {
            let wert = try Schluesselbund.lesen()
            try Schluesselbund.entfernen()
            if let wert {
                let widerruf = Verbindung(build: build)
                defer { widerruf.abbrechen() }
                do { try await widerruf.widerrufen(wert) }
                catch { hinweis = "Lokal abgemeldet. Bitte beende die Sitzung zur Sicherheit auch in der Geräteübersicht im Web." }
            }
        } catch { melden(error) }
    }

    func menueOeffnen() { menue = true }
    func zeige(_ ziel: Ziel) {
        menue = false
        if Bereich.tabs.contains(ziel.bereich) {
            tab = ziel.bereich
            wege[tab] = ziel.id.isEmpty ? [] : [ziel]
        } else { wege[tab, default: []].append(ziel) }
    }

    func oeffnen(_ url: URL) {
        guard Dienstziel.freigegeben, !istDemo, let ziel = Ziel.web(url) else { return }
        wartendesZiel = ziel
        if phase == .bereit || phase == .gesperrt { Task { await pruefen() } }
    }

    func melden(_ fehler: Error) {
        if fehler is CancellationError || (fehler as? URLError)?.code == .cancelled || phase == .gesperrt { return }
        hinweis = fehler.localizedDescription
    }
}
