import SwiftUI
import AuthenticationServices

@MainActor
final class MitteModel: ObservableObject {
    enum Phase: Equatable { case selection, checking, authentication, ready, locked, consent, outage }
    @Published private(set) var phase: Phase = .selection
    @Published private(set) var version: VersionInfo?
    @Published private(set) var start: JSON = .null
    @Published private(set) var me: JSON = .null
    @Published var refresh = 0
    @Published var notice: String?
    @Published var updateNotice = false
    @Published var tab: Area = .start
    @Published var routePaths: [Area:[Destination]] = [:]
    @Published var menu = false
    var drafts: [String:String] = [:]
    var attachments: [String:[Attachment]] = [:]
    private var operations = PendingOperations()
    private let connect: @MainActor (Int) -> AppConnection
    private var service: AppConnection
    private var pendingDestination: Destination?
    private var revision = UUID()
    private var checkRun: Task<Void, Never>?
    private var loaded = false
    private var signOutPending = false
    private var accountID: Int?
    private var zurueckgestellt: Int?
    let appVersion = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
    let build: Int

    convenience init() {
        let number = Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") ?? 0
        self.init(build: number) { Connection(build: $0) }
    }

    init(build: Int, connect: @escaping @MainActor (Int) -> AppConnection) {
        self.build = build
        self.connect = connect
        self.service = connect(build)
    }

    func prepare() async {
        guard !loaded else { return }
        loaded = true
        MediaStore.clear()
        guard service.enabled else { return }
        do {
            if try service.hasSession() { await check() }
        } catch {
            if (error as? ServiceError)?.status == 401 { await signOut() }
            else { phase = .outage }
            report(error)
        }
    }

    /// Only the member's deliberate choice opens the system login.
    func signIn() async {
        guard phase == .selection else { return }
        await check(interactive: true)
    }

    /// On wake, a second trigger also waits for the same check.
    func check(underShield: Bool = false) async {
        await check(interactive: false, underShield: underShield)
    }

    private func check(interactive: Bool, underShield: Bool = false) async {
        guard service.enabled else {
            notice = "Die Verbindung zu MITTE ist in dieser App-Version nicht freigegeben."
            return
        }
        if let checkRun { await checkRun.value; return }
        if signOutPending { await signOut(); return }
        let previous = revision
        let run = Task {
            await checkSession(interactive: interactive, underShield: underShield, revision: previous)
        }
        checkRun = run
        await run.value
        if revision == previous { checkRun = nil }
    }

    private func checkSession(interactive: Bool, underShield: Bool, revision previous: UUID) async {
        guard previous == revision else { return }
        let wasLocked = phase == .locked
        if !underShield || phase != .ready { phase = .checking }
        do {
            let v = try await service.configuration()
            guard previous == revision else { return }
            let kind = try v.check(build)
            version = v
            if kind == .mandatory { protect(.locked); return }
            if try !service.hasSession() {
                guard interactive else {
                    if accountID != nil { await signOut() }
                    else { phase = .selection }
                    return
                }
                phase = .authentication
                try await service.signIn()
                guard previous == revision else { return }
                phase = .checking
            }
            // Fetch identity and current permissions again after a pause too.
            let account = try await load("me")
            guard previous == revision else { return }
            let id = account["id"].integer
            guard id > 0, accountID == nil || accountID == id else { throw ServiceError(status: 401) }
            let content = try await load("home")
            guard previous == revision else { return }
            guard !account["name"].text.isEmpty, case .array = account["aktionen"] else {
                throw ServiceError(status: 503)
            }
            accountID = id
            me = account
            start = content
            phase = .ready
            if underShield { refresh += 1 }
            updateNotice = kind == .recommended && zurueckgestellt != v.latestBuild
            if let destination = pendingDestination { pendingDestination = nil; show(destination) }
        } catch {
            guard previous == revision else { return }
            let failure = error as? ServiceError
            if failure?.code == "APP_UPDATE_REQUIRED" { protect(.locked) }
            else if phase == .authentication {
                phase = .selection
                report(error)
            } else if failure?.status == 401 {
                await signOut()
                report(error)
            } else {
                protect(wasLocked ? .locked : .outage)
            }
        }
    }

    func later() {
        zurueckgestellt = version?.latestBuild
        updateNotice = false
    }

    private func protect(_ condition: Phase) {
        revision = UUID()
        checkRun = nil
        menu = false
        updateNotice = false
        notice = nil
        service.cancel()
        service = connect(build)
        // References are preserved. The server must release content again after the check.
        if pendingDestination == nil { pendingDestination = routePaths[tab]?.last }
        phase = condition
        MediaStore.clear()
        start = .null
        me = .null
        routePaths = [:]
        tab = .start
    }

    private func perform(_ path: String, _ method: String, _ payload: JSON?, _ requestKey: String?) async throws -> Data {
        guard phase == .ready || phase == .checking else { throw CancellationError() }
        let previous = revision
        do {
            let result = try await service.send(path, method, payload, requestKey)
            guard previous == revision else { throw CancellationError() }
            return result
        } catch {
            guard previous == revision else { throw CancellationError() }
            if let failure = error as? ServiceError {
                if failure.code == "APP_UPDATE_REQUIRED" {
                    protect(.locked)
                    let lock = revision
                    if let fresh = try? await service.configuration(), revision == lock, phase == .locked,
                       (try? fresh.check(build)) != nil { version = fresh }
                    throw CancellationError()
                }
                if failure.status == 412 {
                    protect(.consent)
                    throw CancellationError()
                }
                if failure.status == 401 {
                    await signOut()
                    if phase == .selection, notice == nil { report(failure) }
                    throw CancellationError()
                }
            }
            throw error
        }
    }

    func load(_ path: String) async throws -> JSON {
        let d = try await perform(path, "GET", nil, nil)
        let content = try JSONDecoder().decode(JSON.self, from: d)
        if path == "home" {
            guard case .array = content["aufgaben"], case .array = content["hinweise"],
                  case .array = content["termine"], case .array = content["abstimmungen"],
                  case let .int(unread) = content["ungelesen"], unread >= 0 else {
                throw ServiceError(status: 503)
            }
        }
        return content
    }

    @discardableResult
    func send(_ path: String, _ payload: JSON, method: String = "POST") async throws -> JSON {
        guard phase == .ready else { throw CancellationError() }
        let operation = try operations.begin(method, path, payload)
        do {
            let d = try await perform(path, method, payload, operation.requestKey)
            let result: JSON = d.isEmpty ? .null : try JSONDecoder().decode(JSON.self, from: d)
            operations.confirm(operation)
            refresh += 1
            return result
        } catch let failure as ServiceError {
            if failure.status < 500 && failure.status != 408 { operations.confirm(operation) }
            throw failure
        }
    }

    func reload() async {
        do { start = try await load("home") } catch { report(error) }
    }

    func file(_ path: String) async throws -> Data {
        guard phase == .ready else { throw CancellationError() }
        return try await perform(path, "GET", nil, nil)
    }

    func image(_ id: String) async throws -> Data { try await file("media/" + id) }

    func signOut() async {
        let previous = service
        protect(.selection)
        accountID = nil
        drafts.removeAll()
        attachments.removeAll()
        operations = PendingOperations()
        pendingDestination = nil
        version = nil
        zurueckgestellt = nil
        let signOutState = revision
        signOutPending = false
        do {
            try await previous.signOut()
        } catch {
            guard revision == signOutState, phase == .selection else { return }
            if (error as? ServiceError)?.code == "KEYCHAIN" {
                signOutPending = true
                phase = .outage
                notice = "Entsperre das iPhone und wiederhole das Abmelden, um die Sitzung vom Gerät zu entfernen."
            } else {
                notice = "Lokal abgemeldet. Bitte beende die Sitzung zur Sicherheit auch in der Geräteübersicht im Web."
            }
        }
    }

    func openMenu() { menu = true }
    func show(_ destination: Destination) {
        guard phase == .ready else { return }
        menu = false
        if Area.tabs.contains(destination.area) {
            tab = destination.area
            routePaths[tab] = destination.id.isEmpty ? [] : [destination]
        } else { routePaths[tab, default: []].append(destination) }
    }

    func openTarget(_ url: URL) {
        guard service.enabled, let destination = Destination.web(url) else { return }
        pendingDestination = destination
        if phase == .ready || phase == .locked || phase == .consent {
            let previous = revision
            Task { if previous == revision { await check() } }
        }
    }

    func report(_ failure: Error) {
        if failure is CancellationError || (failure as? ASWebAuthenticationSessionError)?.code == .canceledLogin ||
            (failure as? URLError)?.code == .cancelled || phase == .locked { return }
        notice = failure.localizedDescription
    }
}
