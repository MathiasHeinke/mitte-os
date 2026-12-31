import SwiftUI
import UIKit

// The same artwork and the same order as in the desktop app.
// iOS stores the raw values as the chosen icon, so they stay German.
private enum AppIconMotif: String, CaseIterable {
    case summitWithText = "GipfelMitSchrift"
    case sunset = "Abendrot"
    case lightEdge = "Lichtkante"
    case summit = "Gipfel"
    case outlook = "Aussicht"

    var title: String { self == .summitWithText ? "Gipfel mit Schrift" : rawValue }
    // nil restores the default icon from AppIcon.
    var alternative: String? { self == .outlook ? nil : rawValue }

    private var previewImage: String {
        switch self {
        case .summitWithText: "IconSummitWithText"
        case .sunset: "IconSunset"
        case .lightEdge: "IconLightEdge"
        case .summit: "IconSummit"
        case .outlook: "IconOutlook"
        }
    }

    var image: some View {
        GeometryReader { frameGeometry in
            let form = RoundedRectangle(cornerRadius: frameGeometry.size.width * 0.225, style: .continuous)
            Image(previewImage).resizable()
                .clipShape(form).overlay(form.strokeBorder(Color.hairline, lineWidth: 0.5))
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

struct AppIconPicker: View {
    @State private var installed = UIApplication.shared.alternateIconName
    @State private var preview: AppIconMotif?
    @State private var changing = false
    @State private var failed = false

    private var selection: AppIconMotif {
        preview ?? AppIconMotif(rawValue: installed ?? "") ?? .outlook
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 28) {
                VStack(spacing: 10) {
                    selection.image.frame(width: 106, height: 106)
                        .shadow(color: .black.opacity(0.20), radius: 12, y: 7)
                    Text("MITTE").font(.subheadline.weight(.semibold))
                        .foregroundStyle(.white).shadow(color: .black, radius: 3)
                }
                .frame(maxWidth: .infinity).padding(.vertical, 46)
                .background {
                    Image("MorningLight").resizable().scaledToFill()
                        .overlay(LinearGradient(colors: [.clear, .black.opacity(0.36)],
                                                startPoint: .center, endPoint: .bottom))
                }
                .clipShape(.rect(cornerRadius: 28))
                .accessibilityHidden(true)

                Text(selection.title).font(.system(.title, design: .serif, weight: .medium))
                    .accessibilityAddTraits(.isHeader)
                HStack(spacing: 13) {
                    ForEach(AppIconMotif.allCases, id: \.self) { motif in
                        Button { preview = motif } label: {
                            motif.image.overlay {
                                if motif == selection {
                                    RoundedRectangle(cornerRadius: 19, style: .continuous)
                                        .stroke(Color.brandAccent, lineWidth: 2.5).padding(-4)
                                }
                            }
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(motif.title)
                        .accessibilityValue(motif.alternative == installed ? "Auf dem Home-Bildschirm" : "")
                        .accessibilityAddTraits(motif == selection ? .isSelected : [])
                        .accessibilityIdentifier("app-icon-" + motif.rawValue)
                    }
                }
                .disabled(changing)

                if UIApplication.shared.supportsAlternateIcons {
                    Button {
                        Task { await adopt() }
                    } label: {
                        Text(changing ? "Symbol wird geändert …" : "Auswahl übernehmen")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent).controlSize(.large).buttonBorderShape(.capsule)
                    .disabled(changing || selection.alternative == installed)
                    .accessibilityIdentifier("app-icon-apply")
                } else {
                    Text("Auf diesem Gerät lässt sich das App-Symbol nicht ändern.")
                        .foregroundStyle(.secondary)
                }
            }
            .multilineTextAlignment(.center)
            .frame(maxWidth: 414).padding(20).frame(maxWidth: .infinity)
        }
        .background(Color.paper.ignoresSafeArea())
        .navigationTitle("App-Symbol")
        .navigationBarTitleDisplayMode(.inline)
        .alert("Das App-Symbol konnte nicht geändert werden.", isPresented: $failed) {
            Button("OK", role: .cancel) {}
        } message: { Text("Versuche es gleich noch einmal.") }
    }

    private func adopt() async {
        guard !changing, selection.alternative != installed else { return }
        changing = true
        defer { changing = false }
        do {
            try await UIApplication.shared.setAlternateIconName(selection.alternative)
            installed = UIApplication.shared.alternateIconName
            preview = nil
        } catch { failed = true }
    }
}
