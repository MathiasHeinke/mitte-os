import AVFoundation
import LiveKit
import SwiftUI

extension MitteModel {
    var callsAllowed: Bool {
        ServiceTarget.enabled && phase == .ready && me["aktionen"].list.contains("calls")
    }
}

private struct IncomingCall: Identifiable {
    let id: String
    let name: String
    var path: String { "calls/" + id }
}

// Incoming calls are only signaled in the open, unlocked app.
struct CallReceiver: ViewModifier {
    @EnvironmentObject private var model: MitteModel
    @Environment(\.scenePhase) private var windowScene
    @State private var inbox: IncomingCall?
    @State private var conversation: IncomingCall?
    @State private var answered: String?

    private var receiver: Bool { model.callsAllowed && windowScene == .active && conversation == nil }

    func body(content: Content) -> some View {
        content
            .task(id: receiver) {
                guard receiver else { inbox = nil; return }
                while !Task.isCancelled {
                    do {
                        let incoming = try await model.load("calls")["anruf"]
                        try Task.checkCancellation()
                        if incoming.id.isEmpty {
                            inbox = nil
                            answered = nil
                        } else if incoming.id != answered && incoming.id != inbox?.id {
                            inbox = IncomingCall(id: incoming.id, name: incoming.name)
                        }
                    } catch {
                        if Task.isCancelled { return }
                        inbox = nil
                    }
                    do { try await Task.sleep(for: .seconds(3)) } catch { return }
                }
            }
            .alert("Eingehender Anruf", isPresented: Binding(
                get: { inbox != nil }, set: { if !$0 { inbox = nil } }
            ), presenting: inbox) { incoming in
                Button("Annehmen") {
                    answered = incoming.id
                    conversation = incoming
                }
                Button("Ablehnen", role: .destructive) {
                    answered = incoming.id
                    Task {
                        do { _ = try await model.send(incoming.path + "/end", [:]) }
                        catch { model.report(error) }
                    }
                }
            } message: { incoming in Text("\(incoming.name) ruft dich an.") }
            .fullScreenCover(item: $conversation) { incoming in VideoRoom(path: incoming.path, title: incoming.name) }
    }
}

struct CallButton: View {
    let person: JSON
    @EnvironmentObject private var model: MitteModel
    @StateObject private var job = WriteJob()
    @State private var confirm = false
    @State private var conversation: IncomingCall?

    var body: some View {
        if model.callsAllowed && person.id != model.me.id {
            Button { confirm = true } label: { Label("Anrufen", systemImage: "phone") }
                .disabled(job.active)
                .confirmationDialog("\(person.name) anrufen?", isPresented: $confirm, titleVisibility: .visible) {
                    Button("Anrufen") {
                        Task {
                            guard model.callsAllowed else { return }
                            guard let incoming = await job.send(model, "calls", ["an":person["id"]]) else { return }
                            if incoming.id.isEmpty {
                                job.failure = incoming["status"] == "besetzt" ? "Das Mitglied telefoniert bereits." : "Du telefonierst bereits."
                            } else {
                                conversation = IncomingCall(id: incoming.id, name: person.name)
                            }
                        }
                    }
                }
                .reportsFailure(job)
                .sheetActive(conversation != nil)
                .fullScreenCover(item: $conversation) { incoming in VideoRoom(path: incoming.path, title: incoming.name) }
        }
    }
}

struct VideoRoom: View {
    let path: String
    let title: String
    // Only the consent dialog in TerminDetail opens an event room.
    var isEvent = false
    @EnvironmentObject private var model: MitteModel
    @Environment(\.dismiss) private var close
    @Environment(\.scenePhase) private var windowScene
    @StateObject private var room = Room()
    @State private var connected = false
    @State private var ringing = false
    @State private var finished = false
    @State private var failure: String?

    var body: some View {
        GeometryReader { geometry in
            let landscape = geometry.size.width > geometry.size.height && geometry.size.width >= 520 && geometry.size.height >= 234
            let arrangement = landscape
                ? AnyLayout(HStackLayout(spacing: 14))
                : AnyLayout(VStackLayout(spacing: 16))
            arrangement {
                ScrollView {
                    VStack(spacing: 14) {
                        Text(title).font(.title2.bold()).multilineTextAlignment(.center)
                        if room.isRecording {
                            Label("Aufzeichnung läuft", systemImage: "record.circle.fill").foregroundStyle(.red)
                        }
                        if let failure {
                            Text(failure).multilineTextAlignment(.center)
                        } else if connected {
                            if ringing { Text("Es klingelt …").foregroundStyle(.secondary) }
                            if room.connectionState == .reconnecting { ProgressView("Erneut verbinden …") }
                            people(landscape: landscape, height: geometry.size.height)
                        } else {
                            ProgressView("Verbinden …").tint(.brandAccent)
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
                controls(landscape: landscape)
            }
            .padding(landscape ? 10 : 16)
            .frame(width: geometry.size.width, height: geometry.size.height)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.paper.ignoresSafeArea())
        .interactiveDismissDisabled()
        .task { await connect() }
        .task { if !isEvent && model.callsAllowed { await checkCall() } }
        .onChange(of: room.connectionState) {
            if connected && !finished && room.connectionState == .disconnected {
                failure = "Die Verbindung wurde beendet."
                hangUp()
            }
        }
        .onChange(of: windowScene) {
            if windowScene == .background { hangUp(); close() }
        }
        .onDisappear { hangUp() }
    }

    private func controls(landscape: Bool) -> some View {
        let bar = landscape
            ? AnyLayout(VStackLayout(spacing: 14))
            : AnyLayout(HStackLayout(spacing: 20))
        return bar {
            if connected && failure == nil { MediaControls(person: room.localParticipant) }
            Button {
                hangUp()
                close()
            } label: {
                Image(systemName: "phone.down.fill").font(.title2).foregroundStyle(.white)
                    .frame(width: 60, height: 60).background(Color.red, in: Circle())
            }
            .accessibilityLabel("Auflegen")
        }
        .buttonStyle(.plain)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    private func people(landscape: Bool, height: CGFloat) -> some View {
        let guests = room.remoteParticipants.values.sorted { ($0.name ?? "") < ($1.name ?? "") }
        let width: CGFloat = guests.count > 1 ? 145 : (landscape ? 192 : 240)
        let imageHeight: CGFloat = landscape ? max(145, min(360, height - 80)) : 260
        return LazyVGrid(columns: [GridItem(.adaptive(minimum: width))], spacing: 12) {
            ForEach(guests, id: \.identity) { guest in
                VideoImage(person: guest, height: imageHeight)
            }
            VideoImage(person: room.localParticipant, own: true, height: landscape ? imageHeight : 170)
        }
    }

    private func connect() async {
        guard ServiceTarget.enabled, model.phase == .ready else { close(); return }
        do {
            let payload: JSON = isEvent ? ["aufnahme":true] : [:]
            let accessToken = try await model.send(path + "/join", payload)
            guard !Task.isCancelled, !finished else { return }
            guard let url = URL(string: accessToken["url"].text), url.scheme == "wss", url.host != nil,
                  !accessToken["token"].text.isEmpty else { throw ServiceError(status: 403) }
            try await room.connect(url: url.absoluteString, token: accessToken["token"].text)
            guard !Task.isCancelled, !finished else { await room.disconnect(); return }
            connected = true
        } catch {
            failure = "Der Beitritt ist nicht möglich. Prüfe deine Verbindung und die Einladung."
            hangUp()
        }
    }

    private func checkCall() async {
        while !Task.isCancelled && !finished {
            do {
                let incoming = try await model.load(path)
                if incoming["status"] == "beendet" {
                    failure = incoming["grund"] == "abgelehnt" ? "Der Anruf wurde abgelehnt." : "Der Anruf ist beendet."
                    hangUp()
                    return
                }
                ringing = incoming["status"] == "klingelt"
            } catch {
                if !Task.isCancelled {
                    failure = "Der Anruf ist nicht mehr erreichbar."
                    hangUp()
                }
                return
            }
            do { try await Task.sleep(for: .seconds(ringing ? 2 : 15)) } catch { return }
        }
    }

    private func hangUp() {
        guard !finished else { return }
        finished = true
        connected = false
        Task { await room.disconnect() }
        if !isEvent && model.callsAllowed {
            Task { _ = try? await model.send(path + "/end", [:]) }
        }
    }
}

private struct VideoImage: View {
    @ObservedObject var person: Participant
    var own = false
    var height: CGFloat

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 22).fill(Color.hairline)
            if let screen = person.firstScreenShareVideoTrack {
                SwiftUIVideoView(screen, layoutMode: .fit)
            } else if let video = person.firstCameraVideoTrack {
                SwiftUIVideoView(video)
            } else {
                PersonImage(name: person.name ?? "", size: 74)
            }
        }
        .frame(height: height)
        .overlay(alignment: .bottomLeading) {
            Label(own ? "Du" : (person.name ?? "Mitglied"), systemImage: person.isMicrophoneEnabled() ? "mic" : "mic.slash")
                .font(.subheadline.weight(.medium))
                .foregroundStyle(.white).padding(9).background(.black.opacity(0.64), in: Capsule())
                .padding(8)
        }
        .clipShape(RoundedRectangle(cornerRadius: 22))
    }
}

private struct MediaControls: View {
    @ObservedObject var person: LocalParticipant
    @State private var active = false
    @State private var failure = false

    var body: some View {
        Group {
            mediaToggle(camera: false, recipients: person.isMicrophoneEnabled())
            mediaToggle(camera: true, recipients: person.isCameraEnabled())
        }
        .disabled(active)
        .alert("Zugriff nicht möglich", isPresented: $failure) {
            Button("OK", role: .cancel) {}
        } message: { Text("Bitte prüfe die Kamera- und Mikrofonfreigabe in den iPhone-Einstellungen.") }
    }

    private func mediaToggle(camera: Bool, recipients: Bool) -> some View {
        let symbol = camera ? "video" : "mic"
        return Button {
            Task {
                active = true
                defer { active = false }
                if !recipients {
                    let allowed = await AVCaptureDevice.requestAccess(for: camera ? .video : .audio)
                    guard allowed else { failure = true; return }
                }
                do {
                    if camera { try await person.setCamera(enabled: !recipients) }
                    else { try await person.setMicrophone(enabled: !recipients) }
                } catch { failure = true }
            }
        } label: {
            Image(systemName: symbol + (recipients ? ".fill" : ".slash.fill"))
                .font(.title2).foregroundStyle(recipients ? Color.white : Color.primary)
                .frame(width: 60, height: 60)
                .background(recipients ? Color.brandAccent : Color.hairline, in: Circle())
        }
        .accessibilityLabel((camera ? "Kamera" : "Mikrofon") + (recipients ? " ausschalten" : " einschalten"))
    }
}
