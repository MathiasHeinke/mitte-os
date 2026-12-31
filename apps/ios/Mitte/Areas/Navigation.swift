import SwiftUI

/// What matters is the space of a single column, even within a large
/// window. The side margins belong to the respective column.
struct PageMetrics: Equatable {
    var width: CGFloat
    var flat: Bool
    var narrow: Bool { width < 370 }
    var margin: CGFloat { narrow ? 15 : (width > 540 ? 30 : 22) }
}

struct ColumnSelection {
    let entry: Destination?
    let openTarget: (Destination) -> Void
}

private struct PageMetricsKey: EnvironmentKey {
    static let defaultValue = PageMetrics(width: 390, flat: false)
}

private struct ColumnSelectionKey: EnvironmentKey {
    static let defaultValue: ColumnSelection? = nil
}

extension EnvironmentValues {
    var pageMetrics: PageMetrics {
        get { self[PageMetricsKey.self] }
        set { self[PageMetricsKey.self] = newValue }
    }
    var columnSelection: ColumnSelection? {
        get { self[ColumnSelectionKey.self] }
        set { self[ColumnSelectionKey.self] = newValue }
    }
}

/// A new selection in the list replaces the previous detail history. In
/// the compact view, the native back gesture is preserved.
struct AreaLink<Content: View>: View {
    let value: Destination
    let sameEntries: [String]
    let label: () -> Content
    @Environment(\.columnSelection) private var selection

    init(value: Destination, sameEntries: [String] = [], @ViewBuilder label: @escaping () -> Content) {
        self.value = value
        self.sameEntries = sameEntries
        self.label = label
    }

    var body: some View {
        if let selection, value.isEntry {
            let highlighted = selection.entry == value || (selection.entry?.area == value.area
                && sameEntries.contains(selection.entry?.id ?? ""))
            Button { selection.openTarget(value) } label: {
                label()
                    .contentShape(Rectangle())
                    .background {
                        if highlighted {
                            RoundedRectangle(cornerRadius: 16)
                                .fill(Color.accentColor.opacity(0.10))
                                .overlay(alignment: .leading) {
                                    Capsule().fill(.tint).frame(width: 3).padding(.vertical, 12)
                                }
                                .padding(.horizontal, -10)
                        }
                    }
            }
            .accessibilityAddTraits(highlighted ? .isSelected : [])
        } else {
            NavigationLink(value: value) { label() }
        }
    }
}

struct AreaNavigation<Content: View>: View {
    let area: Area
    let content: () -> Content
    @EnvironmentObject private var model: MitteModel
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.verticalSizeClass) private var height
    @ScaledMetric(relativeTo: .body) private var metric: CGFloat = 100
    @State private var openSheetPlan: ColumnPlan?

    init(area: Area, @ViewBuilder content: @escaping () -> Content) {
        self.area = area
        self.content = content
    }

    var body: some View {
        GeometryReader { geometry in
            let route = model.routePaths[area] ?? []
            let current = ColumnPlan(area: area, route: route, width: geometry.size.width,
                                      typeFactor: metric / 100, accessible: typeSize.isAccessibilitySize)
            let plan = openSheetPlan ?? current
            let shown = plan.list + plan.detail
            let links = plan.isSplit ? min(plan.listWidth, geometry.size.width * 0.49) : geometry.size.width
            let flat = height == .compact || geometry.size.height < 440
            HStack(spacing: 0) {
                NavigationStack(path: path(plan.list, origin: shown)) {
                    content().navigationDestination(for: Destination.self) { destination in
                        AreaView(destination: destination)
                    }
                }
                .environment(\.pageMetrics, PageMetrics(width: links, flat: flat))
                .environment(\.columnSelection, selection(plan))
                .frame(width: links)
                if plan.isSplit {
                    Color.hairline.frame(width: 1).accessibilityHidden(true)
                    let trailingSide = max(0, geometry.size.width - links - 1)
                    secondColumn(plan, route: shown)
                        .environment(\.pageMetrics, PageMetrics(width: trailingSide, flat: flat))
                        .frame(width: trailingSide)
                }
            }
            .frame(width: geometry.size.width, height: geometry.size.height)
            .background(Color.paper.ignoresSafeArea())
            .onPreferenceChange(SheetActiveKey.self) { active in
                // Do not remove a presenting stack on rotation. This preserves
                // file selection, ongoing calls, and input focus.
                if active && openSheetPlan == nil { openSheetPlan = current }
                else if !active { openSheetPlan = nil }
            }
        }
    }

    private func selection(_ plan: ColumnPlan) -> ColumnSelection? {
        guard plan.wide else { return nil }
        return ColumnSelection(entry: plan.detail.first) { destination in
            model.routePaths[area] = plan.list + [destination]
        }
    }

    /// After a resize or tab switch, the binding must not overwrite a
    /// newer path with the old stack.
    private func path(_ part: [Destination], origin: [Destination], before: [Destination] = []) -> Binding<[Destination]> {
        Binding(get: { part }, set: { newRoute in
            guard newRoute != part, (model.routePaths[area] ?? []) == origin else { return }
            model.routePaths[area] = before + newRoute
        })
    }

    @ViewBuilder private func secondColumn(_ plan: ColumnPlan, route: [Destination]) -> some View {
        if let destination = plan.detail.first {
            let nextPage = Array(plan.detail.dropFirst())
            NavigationStack(path: path(nextPage, origin: route, before: plan.list + [destination])) {
                AreaView(destination: destination)
                    .navigationDestination(for: Destination.self) { nextItem in AreaView(destination: nextItem) }
                    .toolbar {
                        ToolbarItem(placement: .topBarLeading) {
                            Button { model.routePaths[area] = plan.list } label: {
                                Image(systemName: "xmark")
                            }
                            .accessibilityLabel("Detail schließen")
                            .accessibilityIdentifier("close-detail")
                        }
                    }
            }
            .id(destination)
        } else {
            SelectionHint(area: plan.list.last?.area ?? area)
        }
    }
}

private struct SelectionHint: View {
    let area: Area
    @Environment(\.pageMetrics) private var metrics
    @Environment(\.colorSchemeContrast) private var contrast

    private var title: String {
        switch area {
        case .discussions: "Diskussion auswählen"
        case .tasks, .helpOut, .roadmap: "Aufgabe auswählen"
        case .messages: "Gespräch auswählen"
        case .events: "Termin auswählen"
        case .polls: "Abstimmung auswählen"
        case .decisions: "Entscheidung auswählen"
        case .projects: "Projekt auswählen"
        case .documentation: "Artikel auswählen"
        case .teams: "Team auswählen"
        case .members, .online, .profile: "Mitglied auswählen"
        case .notices: "Hinweis auswählen"
        case .search: "Suchergebnis auswählen"
        case .start: "Eintrag auswählen"
        }
    }

    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: area.symbol).font(.title2)
                .frame(width: 56, height: 56)
                .background(Color.hairline, in: Circle()).accessibilityHidden(true)
            Text(title)
                .font(.system(.title2, design: .serif, weight: .medium))
                .multilineTextAlignment(.center)
                .accessibilityAddTraits(.isHeader)
        }
        .padding(.horizontal, 22)
        .padding(.bottom, metrics.flat ? 20 : 80)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            GeometryReader { geometry in
                Image("MorningLight").resizable().scaledToFill()
                    .frame(width: geometry.size.width, height: geometry.size.height)
                    .clipped()
                    .opacity(0.9)
                    .mask(LinearGradient(stops: [
                        .init(color: .clear, location: contrast == .increased ? 0.69 : 0.50),
                        .init(color: .black, location: 0.93)
                    ], startPoint: .top, endPoint: .bottom))
                    .accessibilityHidden(true)
            }
        }
    }
}

private struct PagePadding: ViewModifier {
    @Environment(\.pageMetrics) private var metrics

    func body(content: Content) -> some View {
        content.padding(.horizontal, metrics.margin)
    }
}

private struct SheetActiveKey: PreferenceKey {
    static let defaultValue = false
    static func reduce(value: inout Bool, nextValue: () -> Bool) {
        let nextItem = nextValue()
        value = value || nextItem
    }
}

extension View {
    func sheetActive(_ active: Bool) -> some View { preference(key: SheetActiveKey.self, value: active) }
    func pageMargin() -> some View { modifier(PagePadding()) }
}
