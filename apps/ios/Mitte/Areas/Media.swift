import SwiftUI
import PDFKit
import AVKit
import UniformTypeIdentifiers

// The own directory can be emptied even after an aborted app run.
enum MediaStore {
    private static let folder = FileManager.default.temporaryDirectory.appendingPathComponent("MITTE-Vorschau", isDirectory: true)

    static func video(_ payload: Data, fileEnding: String) throws -> URL {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appendingPathComponent(UUID().uuidString + "." + fileEnding)
        try payload.write(to: url, options: [.atomic, .completeFileProtection])
        return url
    }

    static func clear() { try? FileManager.default.removeItem(at: folder) }
}

struct Attachment: Identifiable {
    let id: String
    let name: String
    let kind: String
    var payload: Data?
    var format = ""

    var reference: String { "![\(name)](\(kind):\(id))" }
    var image: JSON {
        ["id": .string(id), "format": .string(format), "inhalt": .string(payload?.base64EncodedString() ?? "")]
    }

    static func read(_ url: URL) throws -> Attachment {
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        let info = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey, .contentTypeKey])
        guard info.isRegularFile == true else { throw ServiceError(status: 400) }
        let markdown = ["md", "markdown"].contains(url.pathExtension.lowercased())
        let format = markdown ? "text/markdown" : (info.contentType?.preferredMIMEType ?? "")
        let kind: String
        switch format {
        case "image/png", "image/jpeg", "image/gif", "image/webp", "image/avif": kind = "bild"
        case "application/pdf": kind = "pdf"
        case "video/mp4", "video/quicktime", "video/webm": kind = "video"
        case "text/markdown": kind = "md"
        default: throw ServiceError(status: 400)
        }
        let maxBytes = (kind == "md" ? 1 : 10) * 1024 * 1024
        guard let size = info.fileSize, size > 0, size <= maxBytes else { throw ServiceError(status: 413) }
        let file = try Data(contentsOf: url)
        guard !file.isEmpty, file.count <= maxBytes else { throw ServiceError(status: 413) }
        return make(payload: file, name: url.lastPathComponent, kind: kind, format: format)
    }

    static func make(payload: Data, name: String, kind: String, format: String) -> Attachment {
        let id = String(UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "").prefix(16))
        let title = String(name.filter { !"[]\n\r".contains($0) }.prefix(90))
        return Attachment(id: id, name: title, kind: kind, payload: payload, format: format)
    }

    static func firstImageReference(_ text: String) -> String? {
        TextParts.split(text).compactMap(\.file).first { $0.kind == "bild" }?.id
    }
}

private struct TextParts {
    var text = ""
    var file: Attachment?

    static func split(_ text: String) -> [TextParts] {
        // As in apps/web/file-types.js, optional Markdown titles are allowed.
        let title = #"(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^)\\])*\))"#
        let pattern = #"!\[([^\]\n]*)\]\(\s*<?(bild|pdf|video|md):([a-f0-9]{16})>?(?:\s+\#(title))?\s*\)"#
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return [TextParts(text: text)] }
        let source = text as NSString
        let matches = regex.matches(in: text, range: NSRange(location: 0, length: source.length))
        var parts = [TextParts]()
        var index = 0
        for match in matches {
            let row = source.substring(with: NSRange(location: index, length: match.range.location - index)).trimmed
            if !row.isEmpty { parts.append(TextParts(text: row)) }
            let attachment = Attachment(id: source.substring(with: match.range(at: 3)), name: source.substring(with: match.range(at: 1)),
                                kind: source.substring(with: match.range(at: 2)))
            parts.append(TextParts(file: attachment))
            index = NSMaxRange(match.range)
        }
        let end = source.substring(from: index).trimmed
        if !end.isEmpty { parts.append(TextParts(text: end)) }
        return parts
    }
}

struct PostText: View {
    let text: String
    @State private var file: Attachment?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ForEach(Array(TextParts.split(text).enumerated()), id: \.offset) { _, part in
                if let attachment = part.file {
                    Button { file = attachment } label: {
                        if attachment.kind == "bild" {
                            PostImage(id: attachment.id, caption: attachment.name)
                        } else {
                            Label(attachment.name.isEmpty ? "Anhang öffnen" : attachment.name,
                                  systemImage: attachment.kind == "video" ? "play.rectangle" : "doc.richtext")
                                .font(.subheadline).padding(10)
                                .background(Color.hairline, in: RoundedRectangle(cornerRadius: 12))
                        }
                    }.buttonStyle(.plain)
                } else {
                    styled(part.text).textSelection(.enabled).lineSpacing(3)
                }
            }
        }
        .sheetActive(file != nil)
        .sheet(item: $file) { PreviewSheet(attachment: $0) }
        .onChange(of: text) { file = nil }
    }

    private func styled(_ content: String) -> Text {
        var value = (try? AttributedString(markdown: content, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)))
            ?? AttributedString(content)
        for section in value.runs {
            if let url = section.link, url.scheme != "https" || url.user != nil || url.password != nil {
                value[section.range].link = nil
            }
        }
        return Text(value)
    }
}

struct PostImage: View {
    let id: String
    let caption: String
    var preview = false
    @EnvironmentObject private var model: MitteModel
    @State private var image: UIImage?
    @State private var failure = false

    var body: some View {
        Group {
            if let image {
                if preview {
                    Color.clear.aspectRatio(2.16, contentMode: .fit)
                        .overlay { Image(uiImage: image).resizable().scaledToFill() }.clipped()
                } else {
                    Image(uiImage: image).resizable().scaledToFit()
                }
            } else if failure {
                Label("Bild nicht verfügbar", systemImage: "photo").foregroundStyle(.secondary)
            } else {
                ProgressView().frame(maxWidth: .infinity, minHeight: 75)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .accessibilityLabel(caption)
        .task(id: id) {
            image = nil
            failure = false
            let payload = try? await model.image(id)
            guard !Task.isCancelled else { return }
            if let payload { image = UIImage(data: payload) }
            failure = image == nil
        }
    }
}

private struct PreviewSheet: View {
    let attachment: Attachment
    @EnvironmentObject private var model: MitteModel
    @Environment(\.dismiss) private var close
    @State private var payload: Data?
    @State private var player: AVPlayer?
    @State private var temporaryFile: URL?
    @State private var failure: String?

    var body: some View {
        NavigationStack {
            Group {
                if let failure {
                    EmptyNotice(text: failure, symbol: "doc.badge.ellipsis")
                } else if let player {
                    VideoPlayer(player: player)
                } else if let payload {
                    if attachment.kind == "pdf", let document = PDFDocument(data: payload) { PDFPreview(document: document) }
                    else if attachment.kind == "md" { ScrollView { Text(String(decoding: payload, as: UTF8.self)).textSelection(.enabled).padding() } }
                    else if let image = UIImage(data: payload) {
                        ScrollView([.horizontal, .vertical]) { Image(uiImage: image) }
                    } else { EmptyNotice(text: "Die Datei konnte nicht gelesen werden.") }
                } else { ProgressView() }
            }
            .navigationTitle(attachment.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Fertig") { close() } }
        }
        .task {
            do {
                let content = try await model.image(attachment.id)
                try Task.checkCancellation()
                if attachment.kind == "video" {
                    let fileEnding = attachment.name.lowercased().hasSuffix(".mov") ? "mov" : "mp4"
                    let url = try MediaStore.video(content, fileEnding: fileEnding)
                    temporaryFile = url
                    let asset = AVURLAsset(url: url)
                    guard try await asset.load(.isPlayable) else { failure = "Dieses Videoformat unterstützt das iPhone nicht."; return }
                    try Task.checkCancellation()
                    player = AVPlayer(playerItem: AVPlayerItem(asset: asset))
                } else { payload = content }
            } catch { if !Task.isCancelled { failure = error.localizedDescription } }
        }
        .onDisappear {
            player?.pause()
            player = nil
            if let temporaryFile { try? FileManager.default.removeItem(at: temporaryFile) }
        }
    }
}

private struct PDFPreview: UIViewRepresentable {
    let document: PDFDocument
    func makeUIView(context: Context) -> PDFView {
        let pdfView = PDFView()
        pdfView.document = document
        pdfView.autoScales = true
        return pdfView
    }
    func updateUIView(_ uiView: PDFView, context: Context) {}
}
