import Foundation

/// Only integers for IDs, revisions, and times. There is no implicit rounding.
enum JSON: Codable, Equatable, Sendable, ExpressibleByStringLiteral, ExpressibleByIntegerLiteral,
           ExpressibleByBooleanLiteral, ExpressibleByDictionaryLiteral, ExpressibleByArrayLiteral {
    case null, string(String), int(Int), bool(Bool), array([JSON]), object([String:JSON])
    init(stringLiteral value: String) { self = .string(value) }
    init(integerLiteral value: Int) { self = .int(value) }
    init(booleanLiteral value: Bool) { self = .bool(value) }
    init(dictionaryLiteral elements: (String,JSON)...) { self = .object(Dictionary(uniqueKeysWithValues: elements)) }
    init(arrayLiteral elements: JSON...) { self = .array(elements) }

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let b = try? c.decode(Bool.self) { self = .bool(b) }
        else if let i = try? c.decode(Int.self) { self = .int(i) }
        else if let t = try? c.decode(String.self) { self = .string(t) }
        else if let a = try? c.decode([JSON].self) { self = .array(a) }
        else { self = .object(try c.decode([String:JSON].self)) }
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .null: try c.encodeNil()
        case .bool(let v): try c.encode(v)
        case .int(let v): try c.encode(v)
        case .string(let v): try c.encode(v)
        case .array(let v): try c.encode(v)
        case .object(let v): try c.encode(v)
        }
    }

    subscript(_ name: String) -> JSON {
        get { dictionary[name] ?? .null }
        set { var d = dictionary; d[name] = newValue; self = .object(d) }
    }
    var dictionary: [String:JSON] { if case let .object(v) = self { return v }; return [:] }
    var list: [JSON] { if case let .array(v) = self { return v }; return [] }
    var text: String { if case let .string(v) = self { return v }; return "" }
    var id: String { if case let .int(i) = self["id"] { return String(i) }; return self["id"].text }
    var integer: Int { if case let .int(v) = self { return v }; return 0 }
    var bool: Bool { if case let .bool(v) = self { return v }; return false }
}

struct ServiceError: LocalizedError, Equatable {
    let status: Int
    var code: String = ""
    var errorDescription: String? {
        switch code {
        case "APP_UPDATE_REQUIRED": return "Bitte aktualisiere MITTE."
        case "KEYCHAIN": return "Die Anmeldung konnte nicht im Schlüsselbund gesichert werden."
        case "KONFIGURATION": return "Die Versionsprüfung ist momentan nicht verfügbar."
        case "ANMELDUNG": return "Die Anmeldung konnte nicht bestätigt werden. Bitte versuche es erneut."
        default: break
        }
        switch status {
        case 400, 422: return "Bitte prüfe deine Eingaben."
        case 401: return "Bitte melde dich erneut an."
        case 403: return "Dir fehlt die Freigabe für diese Aktion."
        case 404: return "Dieser Inhalt ist nicht verfügbar."
        case 409: return "Zwischenzeitlich hat sich etwas geändert. Prüfe den neuen Stand, bevor du erneut speicherst."
        case 412: return "Für den Arbeitsbereich braucht MITTE deine Einwilligung zur Verarbeitung deiner politischen Meinungen. Du kannst sie in MITTE OS im Browser erteilen oder widerrufen."
        case 413: return "Die Datei ist zu groß."
        case 429: return "Zu viele Versuche. Bitte warte einen Moment."
        default: return "Der Dienst ist gerade nicht erreichbar. Bitte versuche es erneut."
        }
    }
}

struct VersionInfo: Codable, Equatable {
    let minimumBuild: Int
    let latestBuild: Int
    let latestVersion: String
    let updateUrl: URL
    enum UpdateStatus { case current, recommended, mandatory }

    func check(_ build: Int) throws -> UpdateStatus {
        guard build > 0, minimumBuild > 0, latestBuild >= minimumBuild, !latestVersion.isEmpty,
              updateUrl.scheme == "https", updateUrl.user == nil, updateUrl.password == nil, updateUrl.port == nil,
              updateUrl.absoluteString.range(of: #"^https://(apps\.apple\.com/([a-z]{2}/)?app/([a-zA-Z0-9._%-]+/)?id[0-9]+|testflight\.apple\.com/join/[a-zA-Z0-9]+)$"#, options: .regularExpression) != nil else {
            throw ServiceError(status: 503, code: "KONFIGURATION")
        }
        return build < minimumBuild ? .mandatory : (build < latestBuild ? .recommended : .current)
    }
}

enum Area: String, CaseIterable, Identifiable {
    // The raw values are the German titles and part of stored addresses.
    case start
    case discussions = "diskussionen"
    case tasks = "aufgaben"
    case messages = "nachrichten"
    case search = "suche"
    case events = "termine"
    case polls = "abstimmungen"
    case decisions = "entscheidungen"
    case projects = "projekte"
    case documentation = "dokumentation"
    case members = "mitglieder"
    case teams
    case helpOut = "mithelfen"
    case roadmap
    case profile = "profil"
    case online
    case notices = "hinweise"
    var id: String { rawValue }
    static let tabs: [Area] = [.start, .discussions, .tasks, .messages, .search]
    var title: String {
        switch self {
        case .start: return "Start"
        case .online: return "Gerade online"
        case .notices: return "Posteingang"
        case .profile: return "Mein Profil"
        default: return rawValue.capitalized
        }
    }
    var symbol: String {
        switch self {
        case .start: return "house"
        case .discussions: return "bubble.left.and.bubble.right"
        case .tasks: return "checklist"
        case .messages: return "envelope"
        case .search: return "magnifyingglass"
        case .events: return "calendar"
        case .polls: return "chart.bar"
        case .decisions: return "scalemass"
        case .projects: return "folder"
        case .documentation: return "book"
        case .members: return "person.2"
        case .teams: return "person.3"
        case .helpOut: return "hand.raised"
        case .roadmap: return "map"
        case .profile: return "person.crop.circle"
        case .online: return "circle.fill"
        case .notices: return "bell"
        }
    }
}

struct Destination: Hashable {
    let area: Area
    let id: String
    init(_ area: Area, _ id: String = "") {
        self.area = area
        self.id = id
    }

    static func web(_ url: URL) -> Destination? {
        guard url.scheme == "https", url.host == ServiceTarget.host, url.port == nil, url.user == nil, url.password == nil,
              !url.path(percentEncoded: true).contains("%") else { return nil }
        let pages: [String:Area] = ["/os/start": .start, "/os/fragen": .discussions,
            "/os/aufgaben": .tasks, "/os/aufgaben/roadmap": .roadmap, "/os/termine": .events,
            "/os/wissen": .documentation, "/os/posteingang": .notices, "/os/entscheidungen": .decisions,
            "/os/projekte": .projects, "/os/teams": .teams,
            "/os/abstimmungen": .polls, "/os/mitglieder": .members, "/os/nachrichten": .messages]
        if url.path == "/os/nachrichten",
           let parameter = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
           let value = parameter.first(where: { $0.name == "nachricht" })?.value,
           let id = UUID(uuidString: value) {
            return Destination(.messages, id.uuidString.lowercased())
        }
        if let area = pages[url.path] { return Destination(area) }
        let parts = url.pathComponents
        if parts.count == 5, Array(parts[1...3]) == ["os", "aufgaben", "roadmap"],
           let id = UUID(uuidString: parts[4]) { return Destination(.roadmap, id.uuidString.lowercased()) }
        guard parts.count == 4, parts[1] == "os", let id = UUID(uuidString: parts[3]) else { return nil }
        let contents: [String:Area] = ["frage": .discussions, "aufgabe": .tasks, "termine": .events,
            "konferenz": .events, "projekt": .projects, "wissen": .documentation, "teams": .teams,
            "entscheidung": .decisions]
        return contents[parts[2]].map { Destination($0, id.uuidString.lowercased()) }
    }
}

extension Destination {
    var isEntry: Bool {
        switch area {
        case .start, .notices, .search, .roadmap: return false
        case .profile: return true
        case .tasks: return !id.isEmpty && id != "meine"
        default: return !id.isEmpty
        }
    }
}

/// Both layouts use the same path. Changing the window size only changes
/// where the split is, never the selected entries.
struct ColumnPlan {
    let wide: Bool
    let isSplit: Bool
    let listWidth: CGFloat
    let list: [Destination]
    let detail: [Destination]

    init(area: Area, route: [Destination], width: CGFloat, typeFactor: CGFloat, accessible: Bool) {
        let factor = max(1, typeFactor)
        let minimumList = (292 * factor).rounded(.up)
        let minimumDetail = (340 * factor).rounded(.up)
        wide = !accessible && width >= minimumList + 1 + minimumDetail
        let boundary = wide ? route.firstIndex(where: { $0.isEntry }) ?? route.count : route.count
        list = Array(route.prefix(boundary))
        detail = Array(route.dropFirst(boundary))
        // The home page uses the free space for a two-column overview.
        let overview = list.last?.area ?? area
        isSplit = wide && (overview != .start || !detail.isEmpty)
        let ideal = min((width * 0.41).rounded(), 420 * factor)
        listWidth = isSplit ? min(max(minimumList, ideal), width - minimumDetail - 1) : max(0, width)
    }
}
