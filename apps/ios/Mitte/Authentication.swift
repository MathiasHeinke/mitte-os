import AuthenticationServices
import CryptoKit
import Security
import UIKit

private extension Data {
    var urlEncoded: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

enum Keychain {
    private static let search: [String:Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "de.mitte.os.iphone.geraet",
        kSecAttrAccount as String: ServiceTarget.origin + "/api/v1",
        kSecAttrSynchronizable as String: false
    ]

    static func read() throws -> String? {
        var q = search
        q[kSecReturnData as String] = true
        var value: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &value)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let d = value as? Data, let s = String(data: d, encoding: .utf8) else {
            throw ServiceError(status: 500, code: "KEYCHAIN")
        }
        return s
    }

    static func save(_ value: String) throws {
        let parameters: [String:Any] = [
            kSecValueData as String: Data(value.utf8),
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        var status = SecItemUpdate(search as CFDictionary, parameters as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(search.merging(parameters) { _, fresh in fresh } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw ServiceError(status: 500, code: "KEYCHAIN") }
    }

    static func remove() throws {
        let s = SecItemDelete(search as CFDictionary)
        guard s == errSecSuccess || s == errSecItemNotFound else {
            throw ServiceError(status: 500, code: "KEYCHAIN")
        }
    }
}

@MainActor
final class Authentication: NSObject, ASWebAuthenticationPresentationContextProviding {
    private var dialog: ASWebAuthenticationSession?
    private var window: UIWindow?
    private var run: UUID?
    private var callback: CheckedContinuation<URL, Error>?
    static let callbackURL = ServiceTarget.origin + "/api/v1/auth/callback"

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        window ?? UIWindow()
    }

    private func randomToken() throws -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, 32, &bytes) == errSecSuccess else {
            throw ServiceError(status: 500, code: "ANMELDUNG")
        }
        return Data(bytes).urlEncoded
    }

    static func code(_ url: URL, state: String) throws -> String {
        let failure = ServiceError(status: 401, code: "ANMELDUNG")
        guard var parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else { throw failure }
        let values = parts.queryItems ?? []
        parts.query = nil
        guard parts.string == callbackURL, values.count == 3, ServiceTarget.validToken(state),
              values.first(where: { $0.name == "state" })?.value == state,
              values.first(where: { $0.name == "iss" })?.value == ServiceTarget.origin else { throw failure }
        if values.first(where: { $0.name == "error" })?.value == "access_denied" { throw CancellationError() }
        guard let code = values.first(where: { $0.name == "code" })?.value,
              ServiceTarget.validToken(code) else { throw failure }
        return code
    }

    static func address(build: Int, state: String, verifier: String) throws -> URL {
        let failure = ServiceError(status: 500, code: "ANMELDUNG")
        guard build > 0, ServiceTarget.validToken(state), ServiceTarget.validToken(verifier),
              var destination = URLComponents(string: ServiceTarget.origin + "/api/v1/auth/authorize") else { throw failure }
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).urlEncoded
        destination.queryItems = [
            URLQueryItem(name: "client_id", value: "mitte-ios"),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "redirect_uri", value: callbackURL),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "build", value: String(build))
        ]
        guard let url = destination.url else { throw failure }
        return url
    }

    func start(build: Int) async throws -> JSON {
        let state = try randomToken()
        let verifier = try randomToken()
        let url = try Self.address(build: build, state: state, verifier: verifier)
        guard ServiceTarget.enabled, run == nil,
              let anchorPoint = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene })
                .first(where: { $0.activationState == .foregroundActive && $0.keyWindow != nil })?.keyWindow else {
            throw ServiceError(status: 500, code: "ANMELDUNG")
        }
        let number = UUID()
        let response: URL = try await withTaskCancellationHandler {
            try Task.checkCancellation()
            return try await withCheckedThrowingContinuation { continuationText in
                run = number
                callback = continuationText
                window = anchorPoint
                let session = ASWebAuthenticationSession(url: url,
                    callback: .https(host: ServiceTarget.host, path: "/api/v1/auth/callback")) { [weak self] url, failure in
                    Task { @MainActor in
                        if let url { self?.complete(number, .success(url)) }
                        else { self?.complete(number, .failure(failure ?? CancellationError())) }
                    }
                }
                session.prefersEphemeralWebBrowserSession = true
                session.presentationContextProvider = self
                dialog = session
                if !session.start() {
                    complete(number, .failure(ServiceError(status: 500, code: "ANMELDUNG")))
                }
            }
        } onCancel: { [weak self] in
            Task { @MainActor in
                if self?.run == number { self?.cancel() }
            }
        }
        try Task.checkCancellation()
        let value = try Self.code(response, state: state)
        return ["grant_type":"authorization_code","client_id":"mitte-ios","code":.string(value),
                "redirect_uri":.string(Self.callbackURL),"code_verifier":.string(verifier)]
    }

    // A canceled dialog can still deliver a late response.
    private func complete(_ number: UUID, _ result: Result<URL, Error>) {
        guard run == number, let continuationText = callback else { return }
        run = nil
        callback = nil
        dialog = nil
        window = nil
        continuationText.resume(with: result)
    }

    func cancel() {
        guard let run else { return }
        let session = dialog
        complete(run, .failure(CancellationError()))
        session?.cancel()
    }
}
