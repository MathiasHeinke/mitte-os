import SwiftUI
import UniformTypeIdentifiers

private extension JSON {
    var eventStart: Date {
        self["zeit"].integer > 0 ? instant : Date(timeIntervalSince1970: Double(self["zeiten"].list.first?.integer ?? 0) / 1000)
    }
    var eventPlace: String {
        switch self["ort"]["art"].text {
        case "livekit": return "MITTE Video"
        case "link": return "Online"
        default: return self["ort"]["wert"].text
        }
    }
}

struct EventRow: View {
    let event: JSON
    @Environment(\.pageMetrics) private var metrics
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let date = event.eventStart
        let arrangement = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10))
            : AnyLayout(HStackLayout(spacing: metrics.narrow ? 10 : 14))
        arrangement {
            if typeSize.isAccessibilitySize {
                Text(date.formatted(date: .long, time: .omitted))
                    .font(.subheadline.weight(.semibold)).foregroundStyle(Color.accentColor)
            } else {
                VStack(spacing: 1) {
                    Text(date.formatted(.dateTime.month(.abbreviated)).uppercased())
                        .font(.caption2.weight(.bold)).foregroundStyle(Color.accentColor)
                    Text(date.formatted(.dateTime.day())).font(.title2.weight(.semibold))
                }.frame(minWidth: 40)
            }
            VStack(alignment: .leading, spacing: 5) {
                Text(event.title).font(.body.weight(.semibold)).lineLimit(typeSize.isAccessibilitySize ? nil : 2)
                Group {
                    if event["abgesagt"].bool {
                        Text("Abgesagt")
                    } else if event["zeit"].integer == 0 {
                        Text("Terminabstimmung")
                    } else {
                        Text(date.formatted(date: .omitted, time: .shortened) + " · " + event.eventPlace)
                    }
                }.font(.subheadline).foregroundStyle(.secondary).lineLimit(typeSize.isAccessibilitySize ? nil : 2)
            }.frame(maxWidth: .infinity, alignment: .leading)
            if typeSize.isAccessibilitySize || (metrics.narrow && typeSize >= .xLarge) {
                EmptyView()
            } else if event["ort"]["art"] == "livekit" {
                Image(systemName: "video.fill").foregroundStyle(Color.paper)
                    .frame(width: 40, height: 40).background(Color.primary, in: Circle())
            } else {
                Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
            }
        }
        .contentShape(Rectangle()).accessibilityElement(children: .combine)
    }
}

struct EventsView: View {
    @EnvironmentObject private var model: MitteModel
    @State private var make = false
    var body: some View {
        if model.me["aktionen"].list.contains("events") {
            ServiceView("events", pages: true) { list in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 14) {
                        PageTitle("Termine") { make = true }
                        if list.entries.isEmpty { EmptyNotice(text: "Noch keine Einladungen", symbol: "calendar") }
                        ForEach(list.entries, id: \.id) { event in
                            AreaLink(value: Destination(.events, event.id)) { EventRow(event: event) }
                                .buttonStyle(.plain)
                            Divider()
                        }
                    }.pageMargin().padding(.bottom)
                }
            }
            .sheetActive(make)
            .sheet(isPresented: $make) { EventPlanner() }
        } else {
            EmptyNotice(text: "Die Terminplanung ist für dieses Konto nicht verfügbar.", symbol: "calendar")
                .padding()
        }
    }
}

private struct EventPlanner: View {
    @EnvironmentObject private var model: MitteModel
    @Environment(\.dismiss) private var close
    @StateObject private var job = WriteJob()
    @State private var operation = UUID().uuidString.lowercased()
    @State private var title = ""
    @State private var guests: [String] = []
    @State private var inviting = false
    @State private var times: [Date] = [.now.addingTimeInterval(3600)]
    @State private var isFixed = true
    @State private var duration = 30
    @State private var kind = "adresse"
    @State private var place = ""
    @State private var check = false
    @State private var pending: JSON?

    private var draft: String { "termin/konto/" + model.me.id }
    private var invalid: Bool {
        guests.isEmpty || !placeValid || !(1...160).contains(title.trimmed.count) ||
            Set(events).count != events.count || (events.first ?? 0) <= Int(Date.now.timeIntervalSince1970 * 1000)
    }

    private var events: [Int] {
        times.prefix(isFixed ? 1 : times.count).map { Int($0.timeIntervalSince1970 / 60) * 60000 }.sorted()
    }

    private var placeValid: Bool {
        if kind == "livekit" { return true }
        if kind == "adresse" { return (1...160).contains(place.trimmed.count) }
        guard let link = URL(string: place.trimmed), place.trimmed.count <= 1000 else { return false }
        return link.scheme == "https" && link.host != nil && link.user == nil && link.password == nil
    }

    var body: some View {
        NavigationStack {
            Group {
                if let pending {
                    VStack(alignment: .leading, spacing: 18) {
                        Text(pending.title).font(.headline)
                        NoticeBox(text: "Die Einladung ist noch nicht bestätigt. MITTE prüft zuerst, ob der Termin bereits gespeichert ist. Nur wenn er fehlt, wird dieselbe Einladung erneut gesendet.")
                        Button("Prüfen und bei Bedarf wiederholen") { Task { await send() } }
                            .buttonStyle(.borderedProminent)
                        Spacer()
                    }.padding()
                } else { form }
            }
            .navigationTitle("Termin planen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(pending == nil ? "Abbrechen" : "Schließen") { close() }
                }
                if pending == nil {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Einladen") { Task { await send() } }.disabled(invalid)
                    }
                }
            }
            .disabled(job.active || check)
            .interactiveDismissDisabled(job.active || check)
            .sheet(isPresented: $inviting) { PersonPicker(selection: $guests) }
            .reportsFailure(job)
            .onAppear {
                if let payload = model.drafts[draft] {
                    pending = try? JSONDecoder().decode(JSON.self, from: Data(payload.utf8))
                }
            }
        }
    }

    private var form: some View {
        Form {
            Section {
                TextField("Titel", text: $title)
                Button { inviting = true } label: {
                    Label(guests.isEmpty ? "Mitglieder einladen" : guests.joined(separator: ", "), systemImage: "person.badge.plus")
                }
                Picker("Ort", selection: $kind) {
                    Text("Adresse").tag("adresse")
                    Text("Link").tag("link")
                    if model.me["aktionen"].list.contains("video") { Text("MITTE Video").tag("livekit") }
                }
                if kind != "livekit" {
                    TextField(kind == "adresse" ? "Treffpunkt" : "https://…", text: $place)
                        .keyboardType(kind == "adresse" ? .default : .URL).textInputAutocapitalization(.never)
                }
            }
            Section {
                Toggle("Fester Termin", isOn: $isFixed)
                ForEach(0..<(isFixed ? 1 : times.count), id: \.self) { i in
                    DatePicker(isFixed ? "Beginn" : "Option \(i + 1)", selection: Binding(
                        get: { times.indices.contains(i) ? times[i] : .now },
                        set: { if times.indices.contains(i) { times[i] = $0 } }
                    ), in: Date.now...)
                }
                if !isFixed {
                    if times.count < 12 {
                        Button("Weitere Zeit") { times.append((times.last ?? .now).addingTimeInterval(3600)) }
                    }
                    if times.count > 1 {
                        Button("Letzte Zeit entfernen", role: .destructive) { times.removeLast() }
                    }
                }
                Stepper("\(duration) Minuten", value: $duration, in: 5...480, step: 5)
            } footer: {
                if Set(events).count != events.count { Text("Bitte wähle unterschiedliche Zeiten.") }
                else { Text("Alle Zeiten in deiner Zeitzone. Die eingeladenen Mitglieder erhalten eine Benachrichtigung.") }
            }
        }
    }

    private func send() async {
        guard !check else { return }
        check = true
        defer { check = false }
        do {
            if let pending {
                let id = pending["vorgang"].text
                guard UUID(uuidString: id) != nil else { throw ServiceError(status: 400) }
                do {
                    let event = try await model.load("events/" + id)
                    guard event.id == id, event["von"] == model.me["id"] else { throw ServiceError(status: 403) }
                    openTarget(event)
                } catch let failure as ServiceError where failure.status == 404 {
                    await sendInvitation(pending)
                }
                return
            }
            let people = try await model.selection("members")
            let ids = people.filter { guests.contains($0.name) }.map { $0["id"] }
            guard ids.count == guests.count else {
                job.failure = "Die Gästeliste hat sich geändert. Bitte prüfe deine Auswahl."
                return
            }
            let placePayload: JSON = kind == "livekit" ? ["art":"livekit"] : ["art":.string(kind), "wert":.string(place.trimmed)]
            let payload: JSON = ["vorgang":.string(operation), "titel":.string(title.trimmed), "gaeste":.array(ids),
                               "ort":placePayload, "zeiten":.array(events.map(JSON.int)), "fest":.bool(isFixed), "dauer":.int(duration)]
            await sendInvitation(payload)
        } catch { job.failure = error.localizedDescription }
    }

    private func sendInvitation(_ payload: JSON) async {
        guard model.phase == .ready, !job.active else { return }
        let requestKey = draft
        // Save even before the POST, in case a version check closes the screen.
        if let copy = try? JSONEncoder().encode(payload) {
            model.drafts[requestKey] = String(decoding: copy, as: UTF8.self)
        }
        let event = await job.send(model, "events", payload)
        guard model.phase == .ready, draft == requestKey else { return }
        if let event {
            openTarget(event)
        } else if job.unconfirmed || job.conflict {
            pending = payload
        } else {
            pending = nil
            model.drafts[requestKey] = nil
        }
    }

    private func openTarget(_ event: JSON) {
        model.drafts[draft] = nil
        close()
        model.show(Destination(.events, event.id))
    }
}

// iCalendar is offered for sharing only after approval by the server. The app
// does not store the private guest list in the file system for this.
private struct InvitationFile: Transferable {
    let content: Data
    static var transferRepresentation: some TransferRepresentation {
        DataRepresentation(exportedContentType: UTType(filenameExtension: "ics") ?? .plainText) { (invitation: InvitationFile) in
            invitation.content
        }.suggestedFileName("Termin.ics")
    }
}

struct EventDetail: View {
    let id: String
    @Environment(\.pageMetrics) private var metrics
    @Environment(\.dynamicTypeSize) private var typeSize
    @EnvironmentObject private var model: MitteModel
    @StateObject private var job = WriteJob()
    @State private var calendar: InvitationFile?
    @State private var download = false
    @State private var revision = 0
    @State private var settling: JSON?
    @State private var join = false
    @State private var callOff = false
    @State private var video = false
    @State private var names: [String:String] = [:]
    private var path: String { "events/" + id }
    private var me: String { model.me.id }

    var body: some View {
        ServiceView(path) { event in
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    PageTitle(event.title)
                    Label("\(event["dauer"].integer) Minuten", systemImage: "clock")
                    if !event["abgesagt"].bool, event["ort"]["art"] == "link", let link = URL(string: event["ort"]["wert"].text),
                       link.scheme == "https", let host = link.host {
                        Link(destination: link) { Label(host, systemImage: "link") }
                    } else {
                        Label(event.eventPlace, systemImage: event["ort"]["art"] == "livekit" ? "video" : "mappin")
                    }
                    if event["abgesagt"].bool { NoticeBox(text: "Dieser Termin wurde abgesagt.") }
                    else if event["zeit"].integer > 0 { fixedEvent(event) }
                    else { suggestions(event) }
                    if mayCallOff(event) {
                        Button("Termin absagen", role: .destructive) { callOff = true }
                            .disabled(job.active)
                            .accessibilityIdentifier("call-off-event")
                            .confirmationDialog("„\(event.title)“ wirklich absagen?", isPresented: $callOff, titleVisibility: .visible) {
                                Button("Für alle absagen", role: .destructive) {
                                    save(["aktion":"absagen", "version":event["version"]])
                                }
                                Button("Abbrechen", role: .cancel) {}
                            } message: {
                                Text("Die Einladung wird für alle zurückgenommen. Die Mitglieder können eine Benachrichtigung erhalten.")
                            }
                    }
                    Divider()
                    Text("Eingeladen").font(.headline)
                    ForEach(event["kreis"].list.map(\.integer), id: \.self) { account in
                        AreaLink(value: Destination(.members, String(account))) {
                            let row = metrics.narrow || typeSize >= .xLarge
                                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 5))
                                : AnyLayout(HStackLayout(spacing: 8))
                            HStack {
                                let name = names[String(account)] ?? "Mitglied \(account)"
                                PersonImage(name: name)
                                row {
                                    Text(name).frame(maxWidth: .infinity, alignment: .leading)
                                    if account == event["von"].integer { Text("Organisation").font(.caption) }
                                    else if !event["teilnahmen"][String(account)]["wahl"].text.isEmpty {
                                        Text(event["teilnahmen"][String(account)]["wahl"].text.capitalized).font(.caption)
                                    }
                                }
                            }
                        }.buttonStyle(.plain)
                    }
                }.pageMargin().padding(.bottom, 30)
            }
            .onChange(of: event["version"]) { calendar = nil }
            .confirmationDialog("Zeit verbindlich festlegen?", isPresented: Binding(
                get: { settling != nil }, set: { if !$0 { settling = nil } }
            ), presenting: settling) { time in
                Button("Termin festlegen") {
                    save(["aktion":"festlegen", "zeit":time, "version":event["version"], "ort":event["ort"]])
                }
            }
            .alert("Video beitreten?", isPresented: $join) {
                Button("Zustimmen und beitreten") { video = true }
                Button("Abbrechen", role: .cancel) {}
            } message: {
                Text("Dieser Termin kann aufgezeichnet werden. Mit dem Beitritt stimmst du einer möglichen Aufnahme von Bild und Ton zu. Kamera und Mikrofon bleiben zunächst aus.")
            }
            .sheetActive(video)
            .fullScreenCover(isPresented: $video) { VideoRoom(path: path, title: event.title, isEvent: true) }
        }
        .id(revision)
        .onChange(of: job.conflict) { if job.conflict { revision += 1 } }
        .reportsFailure(job)
        .task {
            if let people = try? await model.selection("members") {
                names = Dictionary(people.map { ($0.id, $0.name) }, uniquingKeysWith: { firstOperation, _ in firstOperation })
            }
        }
    }

    private func mayCallOff(_ event: JSON) -> Bool {
        guard !event["abgesagt"].bool, event["von"] == model.me["id"] else { return false }
        return event["zeit"].integer == 0 || event.instant.addingTimeInterval(Double(event["dauer"].integer) * 60) > Date()
    }

    @ViewBuilder private func fixedEvent(_ event: JSON) -> some View {
        let end = event.instant.addingTimeInterval(Double(event["dauer"].integer) * 60)
        Label(event.instant.formatted(date: .long, time: .shortened), systemImage: "calendar")
            .font(.headline)
        TimelineView(.periodic(from: .now, by: 30)) { time in
            if time.date < end {
                VStack(alignment: .leading, spacing: 12) {
                    let existing = event["teilnahmen"][me]
                    Text("Nimmst du teil?").font(.headline)
                    selection(existing["wahl"]) { choice in
                        save(["aktion":"teilnahme", "wahl":choice, "version":event["version"],
                                   "folge":event["folge"], "vorher":existing["zeit"]])
                    }
                    if event["ort"]["art"] == "livekit" {
                        if model.me["aktionen"].list.contains("video") {
                            if time.date < event.instant.addingTimeInterval(-900) {
                                NoticeBox(text: "Der Videoraum öffnet 15 Minuten vor Beginn.")
                            } else {
                                Button { join = true } label: { Label("Video beitreten", systemImage: "video") }
                                    .buttonStyle(.borderedProminent)
                            }
                        }
                    }
                }
            }
        }
        if let calendar {
            ShareLink(item: calendar, preview: SharePreview(event.title, image: Image(systemName: "calendar"))) {
                Label("Kalenderdatei teilen", systemImage: "square.and.arrow.up")
            }
        } else {
            Button {
                Task {
                    download = true
                    defer { download = false }
                    do { calendar = InvitationFile(content: try await model.file(path + "/calendar")) }
                    catch { job.failure = error.localizedDescription }
                }
            } label: { Label("Kalenderdatei laden", systemImage: "calendar.badge.plus") }.disabled(download)
        }
    }

    @ViewBuilder private func suggestions(_ event: JSON) -> some View {
        let options = event["zeiten"].list
        let reply = event["antworten"][me].list
        Text("Welche Zeiten passen?").font(.headline)
        ForEach(options.indices, id: \.self) { i in
            let time = options[i]
            let date = Date(timeIntervalSince1970: Double(time.integer) / 1000)
            let existing: JSON = reply.indices.contains(i) ? reply[i] : .null
            let accept = event["antworten"].dictionary.values.filter { $0.list.indices.contains(i) && $0.list[i] == "ja" }
            VStack(alignment: .leading, spacing: 8) {
                Text(date.formatted(date: .long, time: .shortened)).font(.headline)
                Text("\(accept.count) Zusagen").foregroundStyle(.secondary)
                if date > .now {
                    selection(existing) { choice in
                        save(["aktion":"antwort", "wahl":choice, "version":event["version"], "zeit":time, "vorher":existing])
                    }
                    if event["von"] == model.me["id"] {
                        Button("Termin festlegen") { settling = time }.disabled(job.active)
                    }
                }
            }
            Divider()
        }
    }

    private func selection(_ existing: JSON, apply: @escaping (JSON) -> Void) -> some View {
        let arrangement = metrics.narrow || typeSize >= .xLarge
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(spacing: 8))
        return arrangement {
            ForEach(["ja", "vielleicht", "nein"], id: \.self) { choice in
                Button {
                    apply(.string(choice))
                } label: {
                    Text(choice.capitalized).frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .foregroundStyle(choice == existing.text ? Color.paper : Color.primary)
                        .background(choice == existing.text ? Color.primary : Color.hairline, in: Capsule())
                }
                .buttonStyle(.plain).disabled(job.active || existing.text == choice)
                .accessibilityAddTraits(existing.text == choice ? .isSelected : [])
            }
        }
    }

    private func save(_ payload: JSON) {
        Task { _ = await job.send(model, path, payload, method: "PUT") }
    }
}
