import SwiftUI

struct HomeView: View {
    @EnvironmentObject private var model: MitteModel
    @Environment(\.accessibilityReduceTransparency) private var opaque
    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.pageMetrics) private var metrics
    @Environment(\.columnSelection) private var columns
    @Environment(\.dynamicTypeSize) private var typeSize

    private var greeting: String {
        switch Calendar.current.component(.hour, from: Date()) {
        case 5..<11: "Guten Morgen"
        case 11..<18: "Guten Tag"
        default: "Guten Abend"
        }
    }

    private var firstName: String {
        model.me.name.split(separator: " ").first.map(String.init) ?? model.me.name
    }

    private var twoColumns: Bool { columns != nil && metrics.width >= 630 && !typeSize.isAccessibilitySize }
    private var columnWidth: CGFloat {
        let space = max(0, metrics.width - 2 * metrics.margin)
        return twoColumns ? (space - 30) / 2 : space
    }

    var body: some View {
        let grid = twoColumns
            ? AnyLayout(HStackLayout(alignment: .top, spacing: 30))
            : AnyLayout(VStackLayout(alignment: .leading, spacing: 22))
        ScrollView {
            grid {
                VStack(alignment: .leading, spacing: 22) {
                    greetingImage
                    notices
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .leading, spacing: 22) {
                    tasks
                    polls
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.top, twoColumns ? 10 : 0)
            }
            .environment(\.pageMetrics, PageMetrics(width: columnWidth, flat: metrics.flat))
            .padding(.horizontal, metrics.margin)
            .padding(.bottom, 35)
        }
        .refreshable { await model.reload() }
        .task(id: model.refresh) {
            if model.refresh > 0 { await model.reload() }
        }
    }

    private var notices: some View {
        let list = model.start["hinweise"].list
        return VStack(spacing: 0) {
            link("Posteingang", list.count, .notices)
            if list.isEmpty { EmptyNotice(text: "Du bist auf dem Laufenden.", symbol: "checkmark.circle") }
            ForEach(list.prefix(2), id: \.identifier) { notice in
                NoticeRow(notice: notice)
            }
        }
    }

    private var tasks: some View {
        let list = model.start["aufgaben"].list
        return VStack(spacing: 0) {
            link("Meine Aufgaben", list.count, .tasks)
            if list.isEmpty { EmptyNotice(text: "Keine offenen Aufgaben", symbol: "checkmark.circle") }
            ForEach(list.prefix(3), id: \.id) { task in
                TaskRow(task: task, compactRow: true)
            }
        }
    }

    @ViewBuilder private var polls: some View {
        let list = model.start["abstimmungen"].list
        if !list.isEmpty {
            VStack(spacing: 4) {
                link("Abstimmungen", list.count, .polls)
                ForEach(list, id: \.id) { question in
                    AreaLink(value: Destination(.discussions, question.id)) {
                        Label(question.title, systemImage: "chart.bar.fill")
                            .font(.body.weight(.medium))
                            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                    }
                }
            }
        }
    }

    private var greetingImage: some View {
        let today = Date.now.formatted(.dateTime.locale(Locale(identifier: "de_DE")).weekday(.wide).day().month(.wide))
        return VStack(alignment: .leading, spacing: 9) {
            Text(today).font(.subheadline.weight(.medium)).foregroundStyle(.secondary)
            (Text(greeting + ", ") + Text(firstName + ".").italic())
                .font(.system(columnWidth < 306 || metrics.flat ? .title : .largeTitle, design: .serif, weight: .medium))
                .fixedSize(horizontal: false, vertical: true)
                .kerning(-1.3).accessibilityAddTraits(.isHeader)
            Color.clear.frame(height: metrics.flat ? 48 : (twoColumns ? 112 : 92))
            if let event = model.start["termine"].list.first {
                AreaLink(value: Destination(.events, event.id)) {
                    EventRow(event: event)
                        .padding(columnWidth < 306 ? 12 : 15)
                        .background {
                            if opaque || contrast == .increased { Color.paper }
                            else { Rectangle().fill(.regularMaterial) }
                        }
                        .clipShape(RoundedRectangle(cornerRadius: 24))
                        .overlay { RoundedRectangle(cornerRadius: 24).stroke(.white.opacity(0.55), lineWidth: 0.9) }
                        .shadow(color: .black.opacity(0.06), radius: 11, y: 6)
                }
                .buttonStyle(.plain)
            } else {
                Color.clear.frame(height: metrics.flat ? 12 : 36)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, metrics.flat ? 4 : 14)
        .background {
            GeometryReader { geometry in
                let margin = twoColumns ? 14 : metrics.margin
                Image("MorningLight").resizable().scaledToFill()
                    .frame(width: geometry.size.width + 2 * margin, height: geometry.size.height + 18)
                    .clipped()
                    .mask(LinearGradient(stops: [
                        .init(color: .clear, location: 0.07),
                        .init(color: .black.opacity(0.10), location: typeSize.isAccessibilitySize ? 0.45 : 0.24),
                        .init(color: .black, location: 0.56), .init(color: .black, location: 0.80),
                        .init(color: .clear, location: 1)
                    ], startPoint: .top, endPoint: .bottom))
                    .offset(x: -margin)
                    .accessibilityHidden(true)
            }
        }
    }

    private func link(_ title: String, _ amount: Int, _ area: Area) -> some View {
        AreaLink(value: Destination(area, area == .tasks ? "meine" : "")) {
            HStack(spacing: 7) {
                Text(title).font(.title3.weight(.semibold))
                Text("\(amount)").font(.subheadline).foregroundStyle(.secondary)
                Spacer()
                Image(systemName: "chevron.right").font(.footnote.weight(.medium)).foregroundStyle(.secondary)
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

struct InboxView: View {
    @EnvironmentObject private var model: MitteModel
    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                PageTitle("Posteingang").padding(.bottom, 18)
                if model.start["hinweise"].list.isEmpty { EmptyNotice(text: "Keine neuen Hinweise") }
                ForEach(model.start["hinweise"].list, id: \.identifier) { notice in
                    NoticeRow(notice: notice)
                }
            }.pageMargin()
        }
        .refreshable { await model.reload() }
    }
}

private struct NoticeRow: View {
    let notice: JSON
    @EnvironmentObject private var model: MitteModel
    @Environment(\.columnSelection) private var columns
    @Environment(\.pageMetrics) private var metrics
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var marking = false
    private var destination: Destination? {
        let parts = notice["ziel"].text.prefix { $0 != "?" }.split(separator: "/")
        let id = parts.last.map(String.init) ?? ""
        switch parts.first {
        case "frage": return Destination(.discussions, id)
        case "aufgabe": return Destination(.tasks, id)
        case "projekt": return Destination(.projects, id)
        case "wissen": return Destination(.documentation, id)
        case "entscheidung": return Destination(.decisions, id)
        case "nachrichten": return Destination(.messages)
        case "termine": return Destination(.events, id)
        default: return notice["art"].text == "direkt" ? Destination(.messages) : nil
        }
    }

    var body: some View {
        HStack(spacing: 4) {
            if let destination {
                Button {
                    markAsRead()
                    if let columns, destination.isEntry { columns.openTarget(destination) }
                    else { model.show(destination) }
                } label: { content }.buttonStyle(.plain)
            } else {
                content
            }
            Button { markAsRead() } label: {
                Image(systemName: "checkmark.circle")
                    .foregroundStyle(.secondary)
                    .frame(width: 44, height: 44)
            }
            .disabled(marking)
            .accessibilityLabel("Als gelesen markieren")
            .accessibilityIdentifier("notice-read-" + notice.id)
        }
        Divider()
    }

    private func markAsRead() {
        guard !marking, !notice.id.isEmpty, model.phase == .ready else { return }
        marking = true
        let account = model.me.id
        Task {
            defer { marking = false }
            guard model.me.id == account else { return }
            do {
                try await model.send("home/read", ["id": .string(notice.id)], method: "PUT")
                await model.reload()
            } catch { model.report(error) }
        }
    }

    private var content: some View {
        HStack(spacing: 12) {
            Image(systemName: notice["art"].text == "erwaehnung" ? "at" : destination?.area.symbol ?? "bell")
                .font(.body).foregroundStyle(.secondary)
                .frame(width: 40, height: 40).background(Color.hairline, in: Circle())
            let row = metrics.narrow || typeSize >= .xLarge
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
                : AnyLayout(HStackLayout(spacing: 10))
            row {
                Text(notice["betreff"].text).font(.body.weight(.medium)).frame(maxWidth: .infinity, alignment: .leading)
                if notice["zeit"].integer > 0 {
                    Text(notice.instant, style: .relative).font(.caption).foregroundStyle(.secondary)
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.vertical, 12).contentShape(Rectangle())
    }
}
