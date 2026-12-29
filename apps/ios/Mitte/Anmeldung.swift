import AuthenticationServices
import CryptoKit
import Security
import UIKit

private extension Data {
    var urlKodiert: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

enum Schluesselbund {
    private static let suche: [String:Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "de.mitte.os.iphone.geraet",
        kSecAttrAccount as String: Dienstziel.ursprung + "/api/v1",
        kSecAttrSynchronizable as String: false
    ]

    static func lesen() throws -> String? {
        var q = suche
        q[kSecReturnData as String] = true
        var wert: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &wert)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let d = wert as? Data, let s = String(data: d, encoding: .utf8) else {
            throw DienstFehler(status: 500, code: "KEYCHAIN")
        }
        return s
    }

    static func speichern(_ wert: String) throws {
        let felder: [String:Any] = [
            kSecValueData as String: Data(wert.utf8),
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        var status = SecItemUpdate(suche as CFDictionary, felder as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(suche.merging(felder) { _, neu in neu } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw DienstFehler(status: 500, code: "KEYCHAIN") }
    }

    static func entfernen() throws {
        let s = SecItemDelete(suche as CFDictionary)
        guard s == errSecSuccess || s == errSecItemNotFound else {
            throw DienstFehler(status: 500, code: "KEYCHAIN")
        }
    }
}

@MainActor
final class Anmeldung: NSObject, ASWebAuthenticationPresentationContextProviding {
    private var dialog: ASWebAuthenticationSession?
    private var fenster: UIWindow?
    static let rueckweg = Dienstziel.ursprung + "/api/v1/auth/callback"

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        fenster ?? UIWindow()
    }

    private func zufall() throws -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, 32, &bytes) == errSecSuccess else {
            throw DienstFehler(status: 500, code: "ANMELDUNG")
        }
        return Data(bytes).urlKodiert
    }

    static func code(_ url: URL, state: String) throws -> String {
        let fehler = DienstFehler(status: 401, code: "ANMELDUNG")
        guard var teile = URLComponents(url: url, resolvingAgainstBaseURL: false) else { throw fehler }
        let werte = teile.queryItems ?? []
        teile.query = nil
        guard teile.string == rueckweg, Set(werte.map(\.name)).count == werte.count,
              werte.first(where: { $0.name == "state" })?.value == state,
              werte.first(where: { $0.name == "iss" })?.value == Dienstziel.ursprung,
              !werte.contains(where: { $0.name == "error" }),
              let code = werte.first(where: { $0.name == "code" })?.value, code.count == 43 else { throw fehler }
        return code
    }

    func starten(build: Int) async throws -> JSON {
        let state = try zufall()
        let pruefwert = try zufall()
        let nachweis = Data(SHA256.hash(data: Data(pruefwert.utf8))).urlKodiert
        var ziel = URLComponents(string: Dienstziel.ursprung + "/api/v1/auth/authorize")!
        ziel.queryItems = [
            URLQueryItem(name: "client_id", value: "mitte-ios"),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "redirect_uri", value: Self.rueckweg),
            URLQueryItem(name: "code_challenge", value: nachweis),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "build", value: String(build))
        ]
        fenster = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
        guard let url = ziel.url, fenster != nil, dialog == nil else { throw DienstFehler(status: 500, code: "ANMELDUNG") }
        defer { dialog = nil; fenster = nil }
        let antwort: URL = try await withCheckedThrowingContinuation { fortsetzung in
            let sitzung = ASWebAuthenticationSession(url: url, callback: .https(host: Dienstziel.host, path: "/api/v1/auth/callback")) { url, fehler in
                if let url { fortsetzung.resume(returning: url) }
                else { fortsetzung.resume(throwing: fehler ?? CancellationError()) }
            }
            sitzung.prefersEphemeralWebBrowserSession = true
            sitzung.presentationContextProvider = self
            dialog = sitzung
            if !sitzung.start() {
                fortsetzung.resume(throwing: DienstFehler(status: 500, code: "ANMELDUNG"))
            }
        }
        let wert = try Self.code(antwort, state: state)
        return ["grant_type":"authorization_code","client_id":"mitte-ios","code":.string(wert),
                "redirect_uri":.string(Self.rueckweg),"code_verifier":.string(pruefwert)]
    }

    func abbrechen() { dialog?.cancel() }
}
