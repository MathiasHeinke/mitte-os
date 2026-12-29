import AVFoundation
import LiveKit
import SwiftUI

extension MitteModell {
    var anrufeErlaubt: Bool {
        !istDemo && Dienstziel.freigegeben && phase == .bereit && ich["aktionen"].liste.contains("calls")
    }
}

private struct Anruf: Identifiable {
    let id: String
    let name: String
    var pfad: String { "calls/" + id }
}

// Eingehende Anrufe werden nur in der geöffneten, entsperrten App signalisiert.
struct AnrufEmpfang: ViewModifier {
    @EnvironmentObject private var modell: MitteModell
    @Environment(\.scenePhase) private var szene
    @State private var eingang: Anruf?
    @State private var gespraech: Anruf?
    @State private var beantwortet: String?

    private var empfang: Bool { modell.anrufeErlaubt && szene == .active && gespraech == nil }

    func body(content: Content) -> some View {
        content
            .task(id: empfang) {
                guard empfang else { eingang = nil; return }
                while !Task.isCancelled {
                    do {
                        let ruf = try await modell.laden("calls")["anruf"]
                        try Task.checkCancellation()
                        if ruf.id.isEmpty {
                            eingang = nil
                            beantwortet = nil
                        } else if ruf.id != beantwortet && ruf.id != eingang?.id {
                            eingang = Anruf(id: ruf.id, name: ruf.name)
                        }
                    } catch {
                        if Task.isCancelled { return }
                        eingang = nil
                    }
                    do { try await Task.sleep(for: .seconds(3)) } catch { return }
                }
            }
            .alert("Eingehender Anruf", isPresented: Binding(
                get: { eingang != nil }, set: { if !$0 { eingang = nil } }
            ), presenting: eingang) { ruf in
                Button("Annehmen") {
                    beantwortet = ruf.id
                    gespraech = ruf
                }
                Button("Ablehnen", role: .destructive) {
                    beantwortet = ruf.id
                    Task {
                        do { _ = try await modell.senden(ruf.pfad + "/end", [:]) }
                        catch { modell.melden(error) }
                    }
                }
            } message: { ruf in Text("\(ruf.name) ruft dich an.") }
            .fullScreenCover(item: $gespraech) { ruf in VideoRaum(pfad: ruf.pfad, titel: ruf.name) }
    }
}

struct AnrufKnopf: View {
    let person: JSON
    @EnvironmentObject private var modell: MitteModell
    @StateObject private var auftrag = Schreibauftrag()
    @State private var bestaetigen = false
    @State private var gespraech: Anruf?

    var body: some View {
        if modell.anrufeErlaubt && person.id != modell.ich.id {
            Button { bestaetigen = true } label: { Label("Anrufen", systemImage: "phone") }
                .disabled(auftrag.aktiv)
                .confirmationDialog("\(person.name) anrufen?", isPresented: $bestaetigen, titleVisibility: .visible) {
                    Button("Anrufen") {
                        Task {
                            guard modell.anrufeErlaubt else { return }
                            guard let ruf = await auftrag.senden(modell, "calls", ["an":person["id"]]) else { return }
                            if ruf.id.isEmpty {
                                auftrag.fehler = ruf["status"] == "besetzt" ? "Das Mitglied telefoniert bereits." : "Du telefonierst bereits."
                            } else {
                                gespraech = Anruf(id: ruf.id, name: person.name)
                            }
                        }
                    }
                }
                .meldeFehler(auftrag)
                .fullScreenCover(item: $gespraech) { ruf in VideoRaum(pfad: ruf.pfad, titel: ruf.name) }
        }
    }
}

struct VideoRaum: View {
    let pfad: String
    let titel: String
    // Nur der Zustimmungsdialog in TerminDetail öffnet einen Terminraum.
    var istTermin = false
    @EnvironmentObject private var modell: MitteModell
    @Environment(\.dismiss) private var schliessen
    @Environment(\.scenePhase) private var szene
    @StateObject private var raum = Room()
    @State private var verbunden = false
    @State private var klingelt = false
    @State private var beendet = false
    @State private var fehler: String?

    var body: some View {
        VStack(spacing: 18) {
            Text(titel).font(.title2.bold()).multilineTextAlignment(.center)
            if raum.isRecording {
                Label("Aufzeichnung läuft", systemImage: "record.circle.fill").foregroundStyle(.red)
            }
            if let fehler {
                Spacer()
                Text(fehler).multilineTextAlignment(.center)
                Spacer()
            } else if verbunden {
                if klingelt { Text("Es klingelt …").foregroundStyle(.secondary) }
                if raum.connectionState == .reconnecting { ProgressView("Erneut verbinden …") }
                personen
            } else {
                Spacer()
                ProgressView("Verbinden …").tint(.white)
                Spacer()
            }
            HStack(spacing: 24) {
                if verbunden && fehler == nil { Mediensteuerung(person: raum.localParticipant) }
                Button {
                    auflegen()
                    schliessen()
                } label: {
                    Image(systemName: "phone.down.fill").font(.title2)
                        .frame(width: 60, height: 60).background(Color.red, in: Circle())
                }
                .accessibilityLabel("Auflegen")
            }
            .buttonStyle(.plain)
        }
        .padding()
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.black.ignoresSafeArea())
        .interactiveDismissDisabled()
        .task { await verbinden() }
        .task { if !istTermin && modell.anrufeErlaubt { await anrufPruefen() } }
        .onChange(of: raum.connectionState) {
            if verbunden && !beendet && raum.connectionState == .disconnected {
                fehler = "Die Verbindung wurde beendet."
                auflegen()
            }
        }
        .onChange(of: szene) {
            if szene == .background { auflegen(); schliessen() }
        }
        .onDisappear { auflegen() }
    }

    private var personen: some View {
        let gaeste = raum.remoteParticipants.values.sorted { ($0.name ?? "") < ($1.name ?? "") }
        return ScrollView {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: gaeste.count > 1 ? 145 : 240))], spacing: 12) {
                ForEach(gaeste, id: \.identity) { gast in
                    Videobild(person: gast)
                }
                Videobild(person: raum.localParticipant, eigen: true)
            }
        }
    }

    private func verbinden() async {
        guard !modell.istDemo, Dienstziel.freigegeben, modell.phase == .bereit else { schliessen(); return }
        do {
            let daten: JSON = istTermin ? ["aufnahme":true] : [:]
            let zugang = try await modell.senden(pfad + "/join", daten)
            guard !Task.isCancelled, !beendet else { return }
            guard let url = URL(string: zugang["url"].text), url.scheme == "wss", url.host != nil,
                  !zugang["token"].text.isEmpty else { throw DienstFehler(status: 403) }
            try await raum.connect(url: url.absoluteString, token: zugang["token"].text)
            guard !Task.isCancelled, !beendet else { await raum.disconnect(); return }
            verbunden = true
        } catch {
            fehler = "Der Beitritt ist nicht möglich. Prüfe deine Verbindung und die Einladung."
            auflegen()
        }
    }

    private func anrufPruefen() async {
        while !Task.isCancelled && !beendet {
            do {
                let ruf = try await modell.laden(pfad)
                if ruf["status"] == "beendet" {
                    fehler = ruf["grund"] == "abgelehnt" ? "Der Anruf wurde abgelehnt." : "Der Anruf ist beendet."
                    auflegen()
                    return
                }
                klingelt = ruf["status"] == "klingelt"
            } catch {
                if !Task.isCancelled {
                    fehler = "Der Anruf ist nicht mehr erreichbar."
                    auflegen()
                }
                return
            }
            do { try await Task.sleep(for: .seconds(klingelt ? 2 : 15)) } catch { return }
        }
    }

    private func auflegen() {
        guard !beendet else { return }
        beendet = true
        verbunden = false
        Task { await raum.disconnect() }
        if !istTermin && modell.anrufeErlaubt {
            Task { _ = try? await modell.senden(pfad + "/end", [:]) }
        }
    }
}

private struct Videobild: View {
    @ObservedObject var person: Participant
    var eigen = false

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 22).fill(.white.opacity(0.13))
            if let video = person.firstScreenShareVideoTrack ?? person.firstCameraVideoTrack {
                SwiftUIVideoView(video)
            } else {
                PersonenBild(name: person.name ?? "", groesse: 74)
            }
        }
        .frame(height: eigen ? 170 : 260)
        .overlay(alignment: .bottomLeading) {
            Label(eigen ? "Du" : (person.name ?? "Mitglied"), systemImage: person.isMicrophoneEnabled() ? "mic" : "mic.slash")
                .font(.subheadline.weight(.medium))
                .padding(9).background(.black.opacity(0.64), in: Capsule())
                .padding(8)
        }
        .clipShape(RoundedRectangle(cornerRadius: 22))
    }
}

private struct Mediensteuerung: View {
    @ObservedObject var person: LocalParticipant
    @State private var aktiv = false
    @State private var fehler = false

    var body: some View {
        Group {
            schalter(kamera: false, an: person.isMicrophoneEnabled())
            schalter(kamera: true, an: person.isCameraEnabled())
        }
        .disabled(aktiv)
        .alert("Zugriff nicht möglich", isPresented: $fehler) {
            Button("OK", role: .cancel) {}
        } message: { Text("Bitte prüfe die Kamera- und Mikrofonfreigabe in den iPhone-Einstellungen.") }
    }

    private func schalter(kamera: Bool, an: Bool) -> some View {
        let symbol = kamera ? "video" : "mic"
        return Button {
            Task {
                aktiv = true
                defer { aktiv = false }
                if !an {
                    let erlaubt = await AVCaptureDevice.requestAccess(for: kamera ? .video : .audio)
                    guard erlaubt else { fehler = true; return }
                }
                do {
                    if kamera { try await person.setCamera(enabled: !an) }
                    else { try await person.setMicrophone(enabled: !an) }
                } catch { fehler = true }
            }
        } label: {
            Image(systemName: symbol + (an ? ".fill" : ".slash.fill"))
                .font(.title2).foregroundStyle(an ? Color.black : Color.white)
                .frame(width: 60, height: 60)
                .background(an ? Color.white : Color.white.opacity(0.24), in: Circle())
        }
        .accessibilityLabel((kamera ? "Kamera" : "Mikrofon") + (an ? " ausschalten" : " einschalten"))
    }
}
