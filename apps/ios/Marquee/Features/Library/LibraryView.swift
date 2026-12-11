import MarqueeKit
import SwiftUI

enum LibraryKind: String, CaseIterable, Identifiable {
    case all, movies, shows
    var id: String { rawValue }
    var title: String {
        switch self {
        case .all: "All"
        case .movies: "Movies"
        case .shows: "Shows"
        }
    }
}

enum LibraryFilter: String, CaseIterable, Identifiable {
    case all, have, missing, wantedMissing = "wanted_missing"
    var id: String { rawValue }
    var title: String {
        switch self {
        case .all: "Everything"
        case .have: "Have it"
        case .missing: "Missing"
        case .wantedMissing: "Wanted, nothing yet"
        }
    }
}

enum LibrarySort: String, CaseIterable, Identifiable {
    case added, title, year
    var id: String { rawValue }
    var title: String {
        switch self {
        case .added: "Recently added"
        case .title: "Title"
        case .year: "Year"
        }
    }
}

@Observable @MainActor
final class LibraryModel {
    let list = Loader<[LibraryCard]>()
    var kind: LibraryKind = .all
    var filter: LibraryFilter = .all
    var sort: LibrarySort = .added
    var query = ""

    func load(_ app: AppModel) async {
        let q = "?filter=\(filter.rawValue)&sort=\(sort.rawValue)" + (query.isEmpty ? "" : "&q=" + (query.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""))
        let kind = kind
        let sort = sort
        await list.run(app) { () async throws(MarqueeError) -> [LibraryCard] in
            if kind != .all {
                let answer: LibraryList = try await app.client.get("/api/\(kind.rawValue)\(q)")
                return answer.items
            }
            let m: LibraryList = try await app.client.get("/api/movies\(q)")
            let s: LibraryList = try await app.client.get("/api/shows\(q)")
            return Self.merge(m.items, s.items, sort: sort)
        }
    }

    /// Movies and shows in one list, ordered the way the server orders one kind.
    static func merge(_ a: [LibraryCard], _ b: [LibraryCard], sort: LibrarySort) -> [LibraryCard] {
        let bare = { (t: String) in t.lowercased().replacingOccurrences(of: #"^(the|a|an) "#, with: "", options: .regularExpression) }
        let all = a + b
        switch sort {
        case .title: return all.sorted { bare($0.title) < bare($1.title) }
        case .year: return all.sorted { ($0.year ?? 0, bare($1.title)) > ($1.year ?? 0, bare($0.title)) }
        case .added: return all.sorted { $0.addedAt > $1.addedAt }
        }
    }

    var totalSize: String {
        let bytes = (list.value ?? []).reduce(0) { $0 + $1.sizeBytes }
        return ByteCountFormatter.string(fromByteCount: Int64(bytes), countStyle: .file)
    }
}

struct LibraryView: View {
    @Environment(AppModel.self) private var app
    @State private var model = LibraryModel()

    var body: some View {
        @Bindable var app = app
        NavigationStack(path: $app.libraryPath) {
            VStack(spacing: 0) {
                Picker("Kind", selection: $model.kind) {
                    ForEach(LibraryKind.allCases) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 16)
                .padding(.bottom, 8)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(LibraryFilter.allCases) { f in
                            Chip(title: f.title, selected: model.filter == f) { model.filter = f }
                        }
                    }
                    .padding(.horizontal, 16)
                }

                LoadedView(loader: model.list, retry: { Task { await model.load(app) } }) { items in
                    grid(items)
                }
            }
            .background(.ink)
            .navigationTitle("Library")
            .searchable(text: $model.query, prompt: "Search your library")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Picker("Sort", selection: $model.sort) {
                            ForEach(LibrarySort.allCases) { Text($0.title).tag($0) }
                        }
                    } label: {
                        Image(systemName: "arrow.up.arrow.down").frame(width: 44, height: 44)
                    }
                    .accessibilityLabel("Sort")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    AvatarButton { app.showingYou = true }.accessibilityIdentifier("avatar")
                }
            }
            .marqueeDestinations()
            .onAppear { Task { await model.load(app) } }
        }
        .task(id: "\(model.kind.rawValue)|\(model.filter.rawValue)|\(model.sort.rawValue)|\(model.query)") {
            if !model.query.isEmpty { try? await Task.sleep(for: .milliseconds(300)) }
            if Task.isCancelled { return }
            await model.load(app)
        }
    }

    private func grid(_ items: [LibraryCard]) -> some View {
        ScrollView {
            if items.isEmpty {
                MessageView(title: model.query.isEmpty ? "Nothing here yet." : "Nothing matches that.", detail: model.filter == .all && model.query.isEmpty ? "Run a scan from Settings → Library on the web, and your movies and shows show up here." : "Try a different filter.")
            } else {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10, alignment: .top), count: 3), spacing: 14) {
                    ForEach(items, id: \.self) { item in
                        NavigationLink(value: TitleRoute(kind: item.isMovie ? .movie : .show, id: item.id)) {
                            VStack(alignment: .leading, spacing: 5) {
                                PosterView(path: item.posterPath, color: item.posterColor, title: item.title)
                                    .overlay(alignment: .topLeading) { badge(item) }
                                Text(item.title).font(.caption.weight(.semibold)).foregroundStyle(.textPrimary).lineLimit(1)
                            }
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("\(item.title), \(item.badge)")
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 12)
                Text("\(items.count) \(noun(items.count)) · \(model.totalSize)")
                    .font(.caption).foregroundStyle(.dim).padding(.vertical, 16)
            }
        }
        .refreshable { await model.load(app) }
    }

    private func noun(_ n: Int) -> String {
        switch model.kind {
        case .movies: n == 1 ? "movie" : "movies"
        case .shows: n == 1 ? "show" : "shows"
        case .all: n == 1 ? "title" : "titles"
        }
    }

    private func badge(_ item: LibraryCard) -> some View {
        Text(item.badge)
            .font(.caption2.weight(.bold))
            .foregroundStyle(item.complete ? Color.amberInk : Color.white)
            .padding(.horizontal, 6).padding(.vertical, 3)
            .background(item.complete ? Color.amber : Color.black.opacity(0.65), in: Capsule())
            .padding(6)
    }
}
