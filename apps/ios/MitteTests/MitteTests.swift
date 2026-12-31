import SwiftUI
import XCTest
@testable import Mitte

final class MitteTests: XCTestCase {
    func testPrivacyShieldUntilLastCheck() throws {
        var shield = Resumption()
        XCTAssertNil(shield.change(.background, needsCheck: true))
        let firstPass = try XCTUnwrap(shield.change(.active, needsCheck: true))
        XCTAssertNil(shield.change(.inactive, needsCheck: true))
        XCTAssertNil(shield.change(.active, needsCheck: true))
        XCTAssertTrue(shield.covered)
        XCTAssertNil(shield.change(.background, needsCheck: true))
        let secondPass = try XCTUnwrap(shield.change(.active, needsCheck: true))
        shield.done(firstPass)
        XCTAssertTrue(shield.covered)
        XCTAssertNil(shield.change(.inactive, needsCheck: true))
        shield.done(secondPass)
        XCTAssertTrue(shield.covered)
        XCTAssertNil(shield.change(.active, needsCheck: true))
        XCTAssertFalse(shield.covered)
    }

    @MainActor
    func testIncompleteHomeStaysCovered() async {
        let service = TestConnection()
        service.signedIn = true
        service.initialResponse = ["aufgaben":[], "hinweise":[]]
        let model = MitteModel(build: 120) { _ in service }
        await model.prepare()
        XCTAssertEqual(model.phase, .outage)
        XCTAssertEqual(model.start, .null)
        XCTAssertEqual(model.me, .null)
    }

    func testThreeUpdateStatesAndInvalidTargets() throws {
        func rules(_ minimum: Int, _ destination: String = "https://apps.apple.com/de/app/id123456") -> VersionInfo {
            VersionInfo(minimumBuild: minimum, latestBuild: 140, latestVersion: "1.4.0", updateUrl: URL(string: destination)!)
        }
        let v = rules(120)
        XCTAssertEqual(try v.check(119), .mandatory)
        XCTAssertEqual(try v.check(120), .recommended)
        XCTAssertEqual(try v.check(139), .recommended)
        XCTAssertEqual(try v.check(140), .current)
        XCTAssertEqual(try v.check(141), .current)
        XCTAssertThrowsError(try rules(141).check(120))
        XCTAssertThrowsError(try rules(0).check(120))
        for url in ["https://apps.apple.com.example.org/app/id123", "http://apps.apple.com/app/id123",
                    "https://apps.apple.com/app/id123?url=https://example.org", "https://testflight.apple.com/"] {
            XCTAssertThrowsError(try rules(120, url).check(120))
        }
    }

    func testContractAndHeaders() throws {
        let id = "21f21cf3-afeb-44d1-b76b-247e4c384a95"
        let path = "tasks/" + id + "/status"
        let payload: JSON = ["fassung": 7, "status": "arbeit"]
        let request = try MobileAPI.request(path, method: "PUT", build: 120, payload: payload,
                                           token: "Beispiel", requestKey: id.uppercased())
        XCTAssertEqual(request.url?.absoluteString, ServiceTarget.origin + "/api/v1/" + path)
        XCTAssertEqual(request.value(forHTTPHeaderField: "X-Mitte-Build"), "120")
        XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer Beispiel")
        XCTAssertEqual(request.value(forHTTPHeaderField: "Idempotency-Key"), id)
        XCTAssertFalse(request.httpShouldHandleCookies)
        XCTAssertEqual(try JSONDecoder().decode(JSON.self, from: XCTUnwrap(request.httpBody)), payload)
        XCTAssertThrowsError(try MobileAPI.request(path, method: "PUT", build: 120, payload: payload,
                                                   token: "Beispiel", requestKey: nil))
        for invalid in ["../me", "/me", "https://example.org", "me#fragment", "auth/authorize", "tasks/{id}"] {
            XCTAssertThrowsError(try MobileAPI.request(invalid, method: "GET", build: 120, payload: nil,
                                                       token: "Beispiel", requestKey: nil))
        }
    }

    func testOnlyFixedServiceTarget() {
        XCTAssertEqual(ServiceTarget.origin, "https://mitte.de")
        XCTAssertTrue(ServiceTarget.allowed(service: "mitte.de", network: "YES"))
        for invalid: String? in [nil, "", "mitte.de.", "mitte.de:443", "https://mitte.de",
                                  "mitte.de@example.org", "staging.mitte.de", "mitte.de.example.org"] {
            XCTAssertFalse(ServiceTarget.allowed(service: invalid, network: "YES"))
        }
        XCTAssertFalse(ServiceTarget.allowed(service: "mitte.de", network: nil))
        XCTAssertFalse(ServiceTarget.allowed(service: "mitte.de", network: "NO"))
        #if DEBUG
        XCTAssertFalse(ServiceTarget.enabled)
        #endif
    }

    @MainActor
    func testSignInAddressAndCallback() async throws {
        let state = String(repeating: "s", count: 43)
        let code = String(repeating: "a", count: 43)
        let verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
        let url = try Authentication.address(build: 120, state: state, verifier: verifier)
        let request = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false))
        XCTAssertEqual(request.scheme, "https")
        XCTAssertEqual(request.host, "mitte.de")
        XCTAssertEqual(request.path, "/api/v1/auth/authorize")
        let parameters = Dictionary(uniqueKeysWithValues: (request.queryItems ?? []).map { ($0.name, $0.value ?? "") })
        XCTAssertEqual(parameters["client_id"], "mitte-ios")
        XCTAssertEqual(parameters["build"], "120")
        XCTAssertEqual(parameters["response_type"], "code")
        XCTAssertEqual(parameters["code_challenge_method"], "S256")
        XCTAssertEqual(parameters["code_challenge"], "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
        XCTAssertEqual(parameters["state"], state)
        XCTAssertEqual(parameters["redirect_uri"], "https://mitte.de/api/v1/auth/callback")
        XCTAssertFalse(url.absoluteString.contains(verifier))
        XCTAssertThrowsError(try Authentication.address(build: 0, state: state, verifier: verifier))

        let base = Authentication.callbackURL + "?iss=https%3A%2F%2Fmitte.de&state=" + state
        let good = base + "&code=" + code
        XCTAssertEqual(try Authentication.code(URL(string: good)!, state: state), code)
        XCTAssertThrowsError(try Authentication.code(URL(string: good)!, state: code))
        let cancellation = URL(string: base + "&error=access_denied")!
        XCTAssertThrowsError(try Authentication.code(cancellation, state: state)) { XCTAssertTrue($0 is CancellationError) }
        for value in [good + "&state=" + state, good + "&code=" + code, good + "#x", good + "&error=denied",
                     good.replacingOccurrences(of: "?iss=", with: "?iss=https://example.org/"),
                     good.replacingOccurrences(of: "/auth/", with: "/fremd/"),
                     good.replacingOccurrences(of: "https://mitte.de/", with: "https://mitte.de:443/"),
                     good.replacingOccurrences(of: "https://mitte.de/", with: "https://name@mitte.de/"),
                     base + "&code=kurz", base + "&code=" + String(repeating: ".", count: 43)] {
            XCTAssertThrowsError(try Authentication.code(URL(string: value)!, state: state))
        }
    }

    func testTokenResponse() throws {
        let access = String(repeating: "a", count: 43)
        let renewal = String(repeating: "_", count: 43)
        let payload: JSON = ["token_type":"Bearer", "access_token":.string(access),
                           "refresh_token":.string(renewal), "expires_in":900]
        let pair = try TokenPair(JSONEncoder().encode(payload))
        XCTAssertEqual(pair.access, access)
        XCTAssertEqual(pair.renewal, renewal)
        XCTAssertEqual(pair.duration, 900)
        let invalid: [(String, JSON)] = [("token_type","Basic"), ("expires_in",0), ("access_token",""),
                                          ("refresh_token",.string(access)), ("refresh_token","fremd\n")]
        for (key, value) in invalid {
            var wrong = payload
            wrong[key] = value
            XCTAssertThrowsError(try TokenPair(JSONEncoder().encode(wrong)))
        }
    }

    func testAppLinks() {
        let id = UUID().uuidString.lowercased()
        XCTAssertEqual(Destination.web(URL(string: ServiceTarget.origin + "/os/aufgabe/" + id)!), Destination(.tasks, id))
        XCTAssertEqual(Destination.web(URL(string: ServiceTarget.origin + "/os/konferenz/" + id)!), Destination(.events, id))
        XCTAssertEqual(Destination.web(URL(string: ServiceTarget.origin + "/os/nachrichten?nachricht=" + id)!), Destination(.messages, id))
        XCTAssertEqual(Destination.web(URL(string: ServiceTarget.origin + "/os/aufgaben/roadmap/" + id)!), Destination(.roadmap, id))
        XCTAssertNil(Destination.web(URL(string: ServiceTarget.origin + "/os/mitglieder/bewerbungen")!))
        XCTAssertNil(Destination.web(URL(string: "https://example.org/os/aufgaben")!))
        XCTAssertNil(Destination.web(URL(string: ServiceTarget.origin + "/os/aufgabe/..%2Fme")!))
    }

    @MainActor
    func testContentAndAppLinkOpenOnlyAfterSignIn() async throws {
        let service = TestConnection()
        let model = MitteModel(build: 120) { _ in service }
        let id = UUID().uuidString.lowercased()
        model.openTarget(URL(string: "https://mitte.de/os/aufgabe/" + id)!)
        await model.prepare()
        XCTAssertEqual(model.phase, .selection)
        XCTAssertTrue(service.calls.isEmpty)
        XCTAssertTrue(model.routePaths.isEmpty)
        await model.signIn()
        XCTAssertEqual(service.calls, ["app-config/ios", "auth/authorize", "me", "home"])
        XCTAssertEqual(model.phase, .ready)
        XCTAssertEqual(model.tab, .tasks)
        XCTAssertEqual(model.routePaths[.tasks], [Destination(.tasks, id)])
        XCTAssertEqual(model.me["id"], 1)
        XCTAssertTrue(model.updateNotice)
        model.later()
        await model.check(underShield: true)
        XCTAssertFalse(model.updateNotice)
        XCTAssertEqual(service.calls.suffix(3), ["app-config/ios", "me", "home"])
    }

    @MainActor
    func testCancellationAndMissingApproval() async {
        let service = TestConnection()
        let model = MitteModel(build: 120) { _ in service }
        service.enabled = false
        await model.prepare()
        await model.signIn()
        XCTAssertTrue(service.calls.isEmpty)
        XCTAssertEqual(model.phase, .selection)
        model.notice = nil
        service.enabled = true
        service.cancelsDuringSignIn = true
        await model.signIn()
        XCTAssertEqual(model.phase, .selection)
        XCTAssertNil(model.notice)
        XCTAssertEqual(service.calls, ["app-config/ios", "auth/authorize"])
    }

    @MainActor
    func testConsentAtSignInAndRevocation() async {
        let service = TestConnection()
        let model = MitteModel(build: 120) { _ in service }
        service.failure = ServiceError(status: 412, code: "CONSENT_REQUIRED")
        await model.signIn()
        XCTAssertEqual(model.phase, .consent)
        XCTAssertEqual(service.calls, ["app-config/ios", "auth/authorize", "me"])
        XCTAssertTrue(service.signedIn)
        service.failure = nil
        await model.check(underShield: true)
        XCTAssertEqual(model.phase, .ready)
        XCTAssertEqual(model.me["id"], 1)
        service.failure = ServiceError(status: 412, code: "CONSENT_REQUIRED")
        await model.reload()
        XCTAssertEqual(model.phase, .consent)
        XCTAssertEqual(model.start, .null)
        XCTAssertEqual(model.me, .null)
        XCTAssertNil(model.notice)
        await model.signOut()
        XCTAssertEqual(model.phase, .selection)
        XCTAssertFalse(service.signedIn)
    }

    @MainActor
    func testLockWithdrawalAndAccountChange() async throws {
        let service = TestConnection()
        service.signedIn = true
        let model = MitteModel(build: 120) { _ in service }
        await model.prepare()
        XCTAssertEqual(service.calls, ["app-config/ios", "me", "home"])
        model.drafts["A"] = "Entwurf"
        model.attachments["A"] = [Attachment(id: "123", name: "Test", kind: "bild")]
        service.minimum = 121
        await model.check(underShield: true)
        XCTAssertEqual(model.phase, .locked)
        XCTAssertTrue(service.signedIn)
        XCTAssertEqual(model.start, .null)
        XCTAssertEqual(model.me, .null)
        do { _ = try await model.load("home"); XCTFail("Sperre fehlt") } catch is CancellationError {}
        do { _ = try await model.send("messages", [:]); XCTFail("Schreibsperre fehlt") } catch is CancellationError {}
        XCTAssertEqual(service.calls, ["app-config/ios", "me", "home", "app-config/ios"])
        service.offline = true
        await model.check()
        XCTAssertEqual(model.phase, .locked)
        service.offline = false
        service.minimum = 120
        await model.check()
        XCTAssertEqual(model.drafts["A"], "Entwurf")
        XCTAssertEqual(model.phase, .ready)
        service.account = 2
        await model.check(underShield: true)
        XCTAssertEqual(model.phase, .selection)
        XCTAssertTrue(model.drafts.isEmpty)
        XCTAssertTrue(model.attachments.isEmpty)
        XCTAssertEqual(model.start, .null)
        XCTAssertFalse(service.signedIn)
        XCTAssertEqual(service.calls.last, "auth/revoke")
    }

    @MainActor
    func testServiceUnreachableAndSessionRevoked() async throws {
        let service = TestConnection()
        service.signedIn = true
        service.offline = true
        let model = MitteModel(build: 120) { _ in service }
        await model.prepare()
        XCTAssertEqual(model.phase, .outage)
        XCTAssertEqual(service.calls, ["app-config/ios"])
        service.offline = false
        await model.check()
        XCTAssertEqual(model.phase, .ready)
        service.failure = ServiceError(status: 401)
        await model.reload()
        XCTAssertEqual(model.phase, .selection)
        XCTAssertEqual(model.start, .null)
        XCTAssertFalse(service.signedIn)
        XCTAssertNotNil(model.notice)
    }

    @MainActor
    func testLockDuringRunningSession() async throws {
        let service = TestConnection()
        service.signedIn = true
        let model = MitteModel(build: 120) { _ in service }
        await model.prepare()
        service.minimum = 121
        service.failure = ServiceError(status: 403, code: "APP_UPDATE_REQUIRED")
        await model.reload()
        XCTAssertEqual(model.phase, .locked)
        XCTAssertEqual(model.start, .null)
        XCTAssertTrue(service.signedIn)
        await model.signOut()
        XCTAssertEqual(model.phase, .selection)
        XCTAssertFalse(service.signedIn)
    }

    @MainActor
    func testLateResponseAfterSignOutIsDiscarded() async {
        let service = TestConnection()
        service.signedIn = true
        let model = MitteModel(build: 120) { _ in service }
        await model.prepare()
        service.beforeResponse = { await model.signOut() }
        await model.reload()
        XCTAssertEqual(model.phase, .selection)
        XCTAssertEqual(model.me, .null)
        XCTAssertEqual(model.start, .null)
        XCTAssertNil(model.notice)
    }

    func testRetryAfterClosedEditor() throws {
        var open = PendingOperations()
        let content: JSON = ["an":["Lea Hahn"],"inhalt":"Hallo"]
        let firstOperation = try open.begin("POST", "messages", content)
        let secondOperation = try open.begin("POST", "messages", ["inhalt":"Hallo","an":["Lea Hahn"]])
        XCTAssertEqual(firstOperation.requestKey, secondOperation.requestKey)
        XCTAssertNotEqual(firstOperation.requestKey, try open.begin("POST", "messages", ["inhalt":"Anders"]).requestKey)
        open.confirm(firstOperation)
        let fresh = try open.begin("POST", "messages", content)
        XCTAssertNotEqual(firstOperation.requestKey, fresh.requestKey)
        open.confirm(secondOperation)
        XCTAssertEqual(fresh.requestKey, try open.begin("POST", "messages", content).requestKey)
    }
}

@MainActor
private final class TestConnection: AppConnection {
    var enabled = true
    var signedIn = false
    var offline = false
    var cancelsDuringSignIn = false
    var minimum = 120
    var account = 1
    var failure: ServiceError?
    var beforeResponse: (@MainActor () async -> Void)?
    var calls: [String] = []
    var initialResponse: JSON = ["aufgaben":[], "hinweise":[], "termine":[], "abstimmungen":[], "ungelesen":0]

    func hasSession() throws -> Bool { signedIn }
    func configuration() async throws -> VersionInfo {
        calls.append("app-config/ios")
        if offline { throw URLError(.notConnectedToInternet) }
        return VersionInfo(minimumBuild: minimum, latestBuild: 140, latestVersion: "1.4.0",
                         updateUrl: URL(string: "https://apps.apple.com/de/app/id123456")!)
    }
    func signIn() async throws {
        calls.append("auth/authorize")
        if cancelsDuringSignIn { throw CancellationError() }
        signedIn = true
    }
    func cancel() {}
    func signOut() async throws {
        calls.append("auth/revoke")
        signedIn = false
    }
    func send(_ path: String, _ method: String, _ payload: JSON?, _ requestKey: String?) async throws -> Data {
        guard signedIn else { throw ServiceError(status: 401) }
        calls.append(path)
        if let failure { throw failure }
        let job = beforeResponse
        beforeResponse = nil
        await job?()
        let response: JSON
        switch path {
        case "me": response = ["id":.int(account), "name":"Mitglied", "aktionen":["tasks"]]
        case "home": response = initialResponse
        default: throw ServiceError(status: 404)
        }
        return try JSONEncoder().encode(response)
    }
}
