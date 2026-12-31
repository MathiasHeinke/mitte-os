import SwiftUI

struct AreaView: View {
    let destination: Destination

    @ViewBuilder var body: some View {
        Group {
            switch destination.area {
            case .start:
                HomeView()
            case .notices:
                InboxView()
            case .tasks, .roadmap, .helpOut:
                if destination.id.isEmpty || destination.id == "meine" || destination.area == .roadmap {
                    TaskList(area: destination.area, mine: destination.id == "meine",
                                  project: destination.area == .roadmap ? destination.id : "")
                }
                else { TaskDetail(id: destination.id) }
            case .discussions, .polls:
                if destination.id.isEmpty { DiscussionList(pollList: destination.area == .polls) }
                else { DiscussionDetail(id: destination.id) }
            case .messages:
                MessagesView(id: destination.id)
            case .events:
                if destination.id.isEmpty { EventsView() }
                else { EventDetail(id: destination.id) }
            case .search:
                SearchView()
            case .projects, .teams, .decisions, .documentation, .members, .online, .profile:
                DirectoryView(destination: destination)
            }
        }
        .frame(maxWidth: destination.area == .start ? 1080 : 780)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.paper.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
    }
}

extension Color {
    static let paper = Color(red: 0.987, green: 0.983, blue: 0.97)
    static let hairline = Color.primary.opacity(0.10)
}

extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
    var urlComponent: String {
        addingPercentEncoding(withAllowedCharacters: CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-._~"))) ?? ""
    }
}

extension JSON {
    var name: String { self["name"].text }
    var title: String { self["titel"].text }
    var content: String { self["inhalt"].text }
    var instant: Date { Date(timeIntervalSince1970: Double(self["zeit"].integer) / 1000) }
    var identifier: String { id.isEmpty ? String(self["id"].integer) : id }
    var entries: [JSON] { self["eintraege"].list }
}

struct PageTitle: View {
    let title: String
    var create: (() -> Void)? = nil
    @Environment(\.pageMetrics) private var metrics
    @Environment(\.dynamicTypeSize) private var typeSize

    init(_ title: String, create: (() -> Void)? = nil) {
        self.title = title
        self.create = create
    }

    var body: some View {
        let arrangement = typeSize.isAccessibilitySize && create != nil
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
            : AnyLayout(HStackLayout(spacing: 10))
        arrangement {
            Text(title)
                .font(.system(metrics.flat || metrics.narrow ? .title : .largeTitle, design: .serif, weight: .medium))
                .fixedSize(horizontal: false, vertical: true)
                .kerning(-0.9)
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityAddTraits(.isHeader)
            if let create {
                Button(action: create) {
                    Image(systemName: "plus").font(.title3)
                        .foregroundStyle(Color.paper)
                        .frame(width: 40, height: 40)
                        .background(Color.primary, in: Circle())
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Neu erstellen").accessibilityIdentifier("create-new")
            }
        }
        .padding(.top, metrics.flat ? 4 : 12)
    }
}

struct PersonImage: View {
    let name: String
    var size: CGFloat = 38
    var photo: String = ""
    @EnvironmentObject private var model: MitteModel
    @State private var image: UIImage?

    var body: some View {
        let tones: [Color] = [.orange, .teal, .pink, .indigo, .brown, .green, .blue]
        let tone = tones[name.utf8.reduce(0) { ($0 + Int($1)) % tones.count }]
        ZStack {
            Circle().fill(tone.opacity(0.19))
            if let image {
                Image(uiImage: image).resizable().scaledToFill()
            } else if name.isEmpty {
                Image(systemName: "person").foregroundStyle(.secondary)
            } else {
                Text(name.split(separator: " ").prefix(2).compactMap(\.first).map(String.init).joined())
                    .font(.system(size: size * 0.38, weight: .semibold))
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .accessibilityHidden(true)
        .task(id: photo) {
            image = nil
            if !photo.isEmpty, let payload = try? await model.image(photo), !Task.isCancelled {
                image = UIImage(data: payload)
            }
        }
    }
}

struct EmptyNotice: View {
    var text: String
    var symbol: String = "tray"
    var body: some View {
        Label(text, systemImage: symbol)
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity, minHeight: 100)
            .multilineTextAlignment(.center)
    }
}

struct NoticeBox: View {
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

struct RetryView: View {
    let failure: String
    var load: () async -> Void
    var body: some View {
        VStack(spacing: 14) {
            Text(failure).foregroundStyle(.secondary).multilineTextAlignment(.center)
            Button("Erneut versuchen") { Task { await load() } }.buttonStyle(.bordered)
        }
        .frame(maxWidth: .infinity, minHeight: 150)
        .padding()
    }
}

// As long as the path stays the same, forms and detail views keep their state. When
// permissions are revoked, previously visible content must not remain either.
struct ServiceView<Content: View>: View {
    @EnvironmentObject private var model: MitteModel
    @Environment(\.scenePhase) private var phase
    let path: String
    var pages: Bool
    var follow: Bool
    var content: (JSON) -> Content
    @State private var response: JSON?
    @State private var loadedPath = ""
    @State private var failure: String?
    @State private var loadMore = false
    @State private var request = UUID()

    init(_ path: String, pages: Bool = false, follow: Bool = true, @ViewBuilder content: @escaping (JSON) -> Content) {
        self.path = path
        self.pages = pages
        self.follow = follow
        self.content = content
    }

    var body: some View {
        Group {
            if let response, loadedPath == path {
                content(response)
                    .safeAreaInset(edge: .bottom, spacing: 0) {
                        if let failure {
                            Button { Task { await fetch() } } label: {
                                Label(failure + " · Erneut versuchen", systemImage: "arrow.clockwise")
                                    .font(.footnote).padding(10).background(.regularMaterial, in: Capsule())
                            }
                        } else if pages && !response["cursor"].text.isEmpty {
                            Button("Weitere laden") { Task { await fetch(nextPage: true) } }
                                .buttonStyle(.bordered).disabled(loadMore)
                                .padding(4).background(.regularMaterial, in: Capsule())
                        }
                    }
                    .refreshable { await fetch() }
            } else if let failure {
                RetryView(failure: failure) { await fetch() }
            } else {
                ProgressView("Wird geladen …").frame(maxWidth: .infinity, minHeight: 150)
            }
        }
        .task(id: path + ":" + String(follow ? model.refresh : 0)) {
            await fetch()
            // Also recheck open details after a notification on the web. The
            // already loaded list pages and drafts are preserved.
            guard follow, !pages,
                  ["tasks/", "discussions/", "events/"].contains(where: { path.hasPrefix($0) }) else { return }
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
                if phase == .active && model.phase == .ready { await fetch() }
            }
        }
    }

    @MainActor private func fetch(nextPage: Bool = false) async {
        let run = UUID()
        request = run
        loadMore = nextPage
        failure = nil
        defer { if request == run { loadMore = false } }
        let cursorValue = nextPage ? response?["cursor"].text ?? "" : ""
        let suffixQuery = cursorValue.isEmpty ? "" : (path.contains("?") ? "&" : "?") + "cursor=" + cursorValue.urlComponent
        do {
            let payload = try await model.load(path + suffixQuery)
            guard !Task.isCancelled, request == run else { return }
            if nextPage, let existing = response {
                var all = payload.dictionary
                var known = Set(existing.entries.map { $0["art"].text + $0.identifier })
                let fresh = payload.entries.filter { known.insert($0["art"].text + $0.identifier).inserted }
                all["eintraege"] = .array(existing.entries + fresh)
                response = .object(all)
            } else {
                response = payload
            }
            loadedPath = path
        } catch {
            guard !Task.isCancelled, request == run else { return }
            if let service = error as? ServiceError, [401, 403, 404].contains(service.status) {
                response = nil
            }
            failure = error.localizedDescription
        }
    }
}

extension MitteModel {
    // Select fields must also offer people and projects beyond the first page.
    func selection(_ path: String) async throws -> [JSON] {
        let account = me.id
        var all = [JSON]()
        var cursor = ""
        var loaded = Set<String>()
        var known = Set<String>()
        repeat {
            try Task.checkCancellation()
            guard phase == .ready, me.id == account else { throw CancellationError() }
            let continuation = cursor.isEmpty ? "" : "&cursor=" + cursor.urlComponent
            let page = try await load(path + (path.contains("?") ? "&" : "?") + "limit=100" + continuation)
            all.append(contentsOf: page.entries.filter { known.insert($0.id).inserted })
            cursor = page["cursor"].text
        } while !cursor.isEmpty && loaded.insert(cursor).inserted
        return all
    }
}

// A response cut off after a successful write must not send anything twice.
@MainActor final class WriteJob: ObservableObject {
    @Published var active = false
    @Published var failure: String?
    @Published var conflict = false
    private(set) var unconfirmed = false
    @discardableResult
    func send(_ model: MitteModel, _ path: String, _ content: JSON, method: String = "POST") async -> JSON? {
        guard !active, model.phase == .ready, !Task.isCancelled else { return nil }
        unconfirmed = false
        active = true
        failure = nil
        conflict = false
        defer { active = false }
        do {
            return try await model.send(path, content, method: method)
        } catch {
            let status = (error as? ServiceError)?.status
            unconfirmed = status == nil || status == 408 || (status ?? 0) >= 500
            if status == 409 {
                conflict = true
                failure = "Der Eintrag hat sich geändert. Prüfe den neuen Stand, bevor du erneut speicherst."
            } else {
                failure = error.localizedDescription
            }
            return nil
        }
    }
}

private struct SendingNotice: ViewModifier {
    @ObservedObject var job: WriteJob
    func body(content: Content) -> some View {
        content.alert(job.unconfirmed ? "Bestätigung ausstehend" : "Änderung nicht übernommen", isPresented: Binding(
            get: { job.failure != nil }, set: { if !$0 { job.failure = nil } }
        )) {
            Button("OK", role: .cancel) {}
        } message: { Text(job.failure ?? "") }
    }
}

extension View {
    func reportsFailure(_ job: WriteJob) -> some View {
        modifier(SendingNotice(job: job))
    }
}
