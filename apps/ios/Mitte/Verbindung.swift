import Foundation

private final class FesteAdresse: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

/// Eine Instanz pro Anmeldung. Im Testdatenmodus wird keine Verbindung angelegt.
@MainActor
final class Verbindung {
    let build: Int
    private var zugang: String?
    private var bis = Date.distantPast
    private var erneuerung: Task<String,Error>?
    private var geschlossen = false
    private let netz: URLSession
    private let anmeldung = Anmeldung()

    init(build: Int) {
        self.build = build
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.urlCredentialStorage = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = 30
        netz = URLSession(configuration: config, delegate: FesteAdresse(), delegateQueue: nil)
    }

    private func abruf(_ pfad: String, _ methode: String, daten: JSON? = nil,
                       token: String? = nil, schluessel: String? = nil) async throws -> Data {
        guard Dienstziel.freigegeben, !geschlossen else { throw CancellationError() }
        var anfrage = try MobilAPI.anfrage(pfad, methode: methode, build: build, daten: daten,
                                           token: token, schluessel: schluessel)
        if pfad == "auth/revoke" { anfrage.timeoutInterval = 5 }
        let (inhalt, antwort) = try await netz.data(for: anfrage)
        try Task.checkCancellation()
        guard !geschlossen, let http = antwort as? HTTPURLResponse else { throw CancellationError() }
        if !(200..<300).contains(http.statusCode) {
            let fehler = try? JSONDecoder().decode(JSON.self, from: inhalt)
            throw DienstFehler(status: http.statusCode, code: fehler?["code"].text ?? "")
        }
        return inhalt
    }

    func konfiguration() async throws -> Versionen {
        let daten = try await abruf("app-config/ios", "GET")
        let antwort = try JSONDecoder().decode(Versionen.self, from: daten)
        _ = try antwort.pruefen(build)
        return antwort
    }

    private func tauschen(_ parameter: JSON) async throws -> String {
        let daten = try await abruf("auth/token", "POST", daten: parameter)
        let antwort = try JSONDecoder().decode(JSON.self, from: daten)
        let token = antwort["access_token"].text
        let weiter = antwort["refresh_token"].text
        guard !token.isEmpty, !weiter.isEmpty, antwort["expires_in"].zahl > 0 else {
            throw DienstFehler(status: 401, code: "ANMELDUNG")
        }
        try Schluesselbund.speichern(weiter)
        zugang = token
        bis = Date().addingTimeInterval(Double(antwort["expires_in"].zahl - 30))
        return token
    }

    func anmelden() async throws {
        let parameter = try await anmeldung.starten(build: build)
        _ = try await tauschen(parameter)
    }

    private func aktuell() async throws -> String {
        if let zugang, Date() < bis { return zugang }
        if let erneuerung { return try await erneuerung.value }
        guard let wert = try Schluesselbund.lesen() else { throw DienstFehler(status: 401) }
        let auftrag = Task {
            try await tauschen(["client_id":"mitte-ios","grant_type":"refresh_token","refresh_token":.string(wert)])
        }
        erneuerung = auftrag
        defer { erneuerung = nil }
        return try await auftrag.value
    }

    func senden(_ pfad: String, _ methode: String, _ daten: JSON?, _ schluessel: String?) async throws -> Data {
        let token = try await aktuell()
        do {
            return try await abruf(pfad, methode, daten: daten, token: token, schluessel: schluessel)
        } catch let fehler as DienstFehler where fehler.status == 401 {
            if zugang == token { bis = .distantPast }
            let neu = try await aktuell()
            return try await abruf(pfad, methode, daten: daten, token: neu, schluessel: schluessel)
        }
    }

    func abbrechen() {
        geschlossen = true
        anmeldung.abbrechen()
        erneuerung?.cancel()
        zugang = nil
        netz.invalidateAndCancel()
    }

    func widerrufen(_ wert: String) async throws {
        _ = try await abruf("auth/revoke", "POST", daten: ["token":.string(wert)])
    }
}
