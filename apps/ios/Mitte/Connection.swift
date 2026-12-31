import Foundation

private final class FixedAddress: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor
protocol AppConnection: AnyObject {
    var enabled: Bool { get }
    func hasSession() throws -> Bool
    func configuration() async throws -> VersionInfo
    func signIn() async throws
    func send(_ path: String, _ method: String, _ payload: JSON?, _ requestKey: String?) async throws -> Data
    func cancel()
    func signOut() async throws
}

/// The access token stays in memory. Only the rotating refresh token may be kept
/// in the device-bound keychain.
struct TokenPair {
    let access: String
    let renewal: String
    let duration: Int

    init(_ payload: Data) throws {
        let response = try JSONDecoder().decode(JSON.self, from: payload)
        access = response["access_token"].text
        renewal = response["refresh_token"].text
        duration = response["expires_in"].integer
        guard response["token_type"].text == "Bearer", duration > 0, access != renewal,
              ServiceTarget.validToken(access), ServiceTarget.validToken(renewal) else {
            throw ServiceError(status: 401, code: "ANMELDUNG")
        }
    }
}

@MainActor
final class Connection: AppConnection {
    let build: Int
    var enabled: Bool { ServiceTarget.enabled && build > 0 }
    private var accessToken: String?
    private var expiry = Date.distantPast
    private var renewal: Task<String,Error>?
    private var closed = false
    private let network: URLSession
    private let authentication = Authentication()

    init(build: Int) {
        self.build = build
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.urlCredentialStorage = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = 30
        network = URLSession(configuration: config, delegate: FixedAddress(), delegateQueue: nil)
    }

    private func retrieve(_ path: String, _ method: String, payload: JSON? = nil,
                       token: String? = nil, requestKey: String? = nil) async throws -> Data {
        guard enabled, !closed else { throw CancellationError() }
        try Task.checkCancellation()
        var request = try MobileAPI.request(path, method: method, build: build, payload: payload,
                                           token: token, requestKey: requestKey)
        if path == "auth/revoke" { request.timeoutInterval = 5 }
        let (content, response) = try await network.data(for: request)
        try Task.checkCancellation()
        guard !closed else { throw CancellationError() }
        guard let http = response as? HTTPURLResponse, http.url == request.url else {
            throw ServiceError(status: 503)
        }
        if !(200..<300).contains(http.statusCode) {
            let failure = try? JSONDecoder().decode(JSON.self, from: content)
            throw ServiceError(status: http.statusCode, code: failure?["code"].text ?? "")
        }
        return content
    }

    func configuration() async throws -> VersionInfo {
        let payload = try await retrieve("app-config/ios", "GET")
        let response = try JSONDecoder().decode(VersionInfo.self, from: payload)
        _ = try response.check(build)
        return response
    }

    private func exchange(_ parameter: JSON) async throws -> String {
        let payload = try await retrieve("auth/token", "POST", payload: parameter)
        let token = try TokenPair(payload)
        do {
            try Keychain.save(token.renewal)
        } catch {
            // The server has already redeemed the one-time code.
            try? await revoke(token.renewal)
            throw error
        }
        accessToken = token.access
        expiry = Date().addingTimeInterval(Double(token.duration) - 30)
        return token.access
    }

    func hasSession() throws -> Bool {
        guard enabled, !closed, let value = try Keychain.read() else { return false }
        guard ServiceTarget.validToken(value) else { throw ServiceError(status: 401) }
        return true
    }

    func signIn() async throws {
        guard enabled, !closed else { throw CancellationError() }
        let parameter = try await authentication.start(build: build)
        _ = try await exchange(parameter)
    }

    private func current() async throws -> String {
        guard enabled, !closed else { throw CancellationError() }
        if let accessToken, Date() < expiry { return accessToken }
        // With parallel requests, the same refresh token may only go to the server once.
        if let renewal { return try await renewal.value }
        guard let value = try Keychain.read(), ServiceTarget.validToken(value) else {
            throw ServiceError(status: 401)
        }
        let job = Task {
            try await exchange(["client_id":"mitte-ios","grant_type":"refresh_token","refresh_token":.string(value)])
        }
        renewal = job
        defer { renewal = nil }
        return try await job.value
    }

    func send(_ path: String, _ method: String, _ payload: JSON?, _ requestKey: String?) async throws -> Data {
        let token = try await current()
        do {
            return try await retrieve(path, method, payload: payload, token: token, requestKey: requestKey)
        } catch let failure as ServiceError where failure.status == 401 {
            if accessToken == token { expiry = .distantPast }
            let fresh = try await current()
            return try await retrieve(path, method, payload: payload, token: fresh, requestKey: requestKey)
        }
    }

    func cancel() {
        closed = true
        authentication.cancel()
        renewal?.cancel()
        accessToken = nil
        network.invalidateAndCancel()
    }

    private func revoke(_ value: String) async throws {
        _ = try await retrieve("auth/revoke", "POST", payload: ["token":.string(value)])
    }

    func signOut() async throws {
        cancel()
        guard enabled else { return }
        let value = try? Keychain.read()
        try Keychain.remove()
        guard let value, ServiceTarget.validToken(value) else { return }
        let revocation = Connection(build: build)
        defer { revocation.cancel() }
        try await revocation.revoke(value)
    }
}
