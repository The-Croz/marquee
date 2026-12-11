import MarqueeKit
import SwiftUI

/// What a search looks through.
enum SearchMode: String, CaseIterable, Identifiable {
    case all, titles, people, studios, genres
    var id: String { rawValue }
    var title: String {
        switch self {
        case .all: "All"
        case .titles: "Titles"
        case .people: "People"
        case .studios: "Studios"
        case .genres: "Genres"
        }
    }
}

@Observable @MainActor
final class SearchModel {
    var query = ""
    var mode: SearchMode = .all
    private(set) var inLibrary: [LibraryCard] = []
    private(set) var elsewhere: [SearchResult] = []
    private(set) var found = FindResult()
    private(set) var searching = false
    private(set) var problem: String?
    private(set) var searched = false

    private var wantsTitles: Bool { mode == .all || mode == .titles }

    func run(_ app: AppModel) async {
        let q = query.trimmingCharacters(in: .whitespaces)
        guard !q.isEmpty || mode == .genres else {
            inLibrary = []; elsewhere = []; found = FindResult(); searched = false; problem = nil
            return
        }
        try? await Task.sleep(for: .milliseconds(350))
        if Task.isCancelled { return }
        searching = true
        defer { searching = false }
        let enc = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? q
        do {
            if wantsTitles {
                let m: LibraryList = try await app.client.get("/api/movies?q=\(enc)")
                let s: LibraryList = try await app.client.get("/api/shows?q=\(enc)")
                inLibrary = Array((m.items + s.items).prefix(15))
                // TMDB's results are a bonus: if they fail, what's in the library still shows.
                let tmdb: SearchResults? = app.user?.role == .kid ? nil : try? await app.client.get("/api/library/search?q=\(enc)")
                elsewhere = (tmdb?.results ?? []).filter { $0.libraryId == nil }
            } else {
                inLibrary = []; elsewhere = []
            }
            if mode != .titles {
                found = (try? await app.client.get("/api/discover/find?mode=\(mode.rawValue)&q=\(enc)")) ?? FindResult()
            } else {
                found = FindResult()
            }
            problem = nil
            searched = true
        } catch {
            if case .signedOut = error { app.handle(error); return }
            if case .cancelled = error { return }
            problem = error.fullText
        }
    }

    var nothing: Bool { inLibrary.isEmpty && elsewhere.isEmpty && found.people.isEmpty && found.studios.isEmpty && found.genres.isEmpty }
}

/// Search: titles in your library and on TMDB, and the people, studios, networks and genres behind them.
struct SearchView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @State private var model = SearchModel()
    @State private var opened: DiscoverCard?

    var body: some View {
        @Bindable var app = app
        @Bindable var model = model
        NavigationStack(path: $app.searchPath) {
            List {
                if let problem = model.problem {
                    Text(problem).font(.subheadline).foregroundStyle(.warn).listRowBackground(Color.clear)
                }
                if model.searched && model.nothing && model.problem == nil {
                    MessageView(title: "Nothing found for “\(model.query)”.", detail: "Check the spelling, or try another kind of search.").listRowBackground(Color.clear)
                }
                if !model.found.people.isEmpty {
                    Section {
                        ForEach(model.found.people) { p in
                            NavigationLink(value: PersonRoute(id: p.id, name: p.name)) { personRow(p) }.listRowBackground(Color.panel)
                        }
                    } header: { header("People") }
                }
                if !model.found.studios.isEmpty {
                    Section {
                        ForEach(model.found.studios, id: \.key) { s in
                            NavigationLink(value: BrowseRoute(by: s.kind, value: String(s.id), title: s.name)) { studioRow(s) }.listRowBackground(Color.panel)
                        }
                    } header: { header("Studios & networks") }
                }
                if !model.found.genres.isEmpty {
                    Section {
                        ForEach(model.found.genres, id: \.self) { g in
                            NavigationLink(value: BrowseRoute(by: "genre", value: g, title: g)) {
                                Text(g).font(.subheadline.weight(.semibold)).foregroundStyle(.textPrimary).frame(minHeight: 36)
                            }
                            .listRowBackground(Color.panel)
                        }
                    } header: { header("Genres") }
                }
                if !model.inLibrary.isEmpty {
                    Section {
                        ForEach(model.inLibrary, id: \.self) { item in
                            NavigationLink(value: TitleRoute(kind: item.isMovie ? .movie : .show, id: item.id)) {
                                row(poster: item.posterPath, color: item.posterColor, title: item.title, sub: "\(item.isMovie ? "Movie" : "Show") · \(item.year.map(String.init) ?? "") · \(item.badge)")
                            }
                            .listRowBackground(Color.panel)
                        }
                    } header: { header("In your library") }
                }
                if !model.elsewhere.isEmpty {
                    Section {
                        ForEach(model.elsewhere) { r in
                            Button { opened = card(r) } label: {
                                row(poster: r.posterPath, color: nil, title: r.title, sub: "\(r.kind == "movie" ? "Movie" : "Show") · \(r.year.map(String.init) ?? "")")
                            }
                            .buttonStyle(.plain)
                            .listRowBackground(Color.panel)
                        }
                    } header: { header("Not in your library yet") }
                }
                if model.query.isEmpty && model.mode != .genres {
                    MessageView(title: "Search titles, people, studios or genres.", detail: "").listRowBackground(Color.clear)
                }
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(.ink)
            .navigationTitle("Search")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } } }
            .searchable(text: $model.query, placement: .navigationBarDrawer(displayMode: .always), prompt: prompt)
            .searchScopes($model.mode, activation: .onSearchPresentation) {
                ForEach(SearchMode.allCases) { Text($0.title).tag($0) }
            }
            .marqueeDestinations()
            .overlay { if model.searching && model.nothing { ProgressView().tint(.amber) } }
        }
        .task(id: "\(model.mode.rawValue)|\(model.query)") { await model.run(app) }
        .sheet(item: $opened) { DiscoverTitleSheet(card: $0) }
    }

    private var prompt: String {
        switch model.mode {
        case .all: "Titles, people, studios…"
        case .titles: "Movies and shows"
        case .people: "Actors, directors, producers"
        case .studios: "Studios and networks"
        case .genres: "Genres"
        }
    }

    private func header(_ text: String) -> some View {
        Text(text).font(.footnote.weight(.semibold)).foregroundStyle(.muted).textCase(nil)
    }

    private func personRow(_ p: PersonHit) -> some View {
        HStack(spacing: 12) {
            Group {
                if let url = TMDBImage.url(path: p.profilePath, size: .w185) {
                    AsyncImage(url: url) { phase in if let i = phase.image { i.resizable().scaledToFill() } else { Color.raised } }
                } else {
                    Text(String(p.name.prefix(1))).font(.titleDisplay(20)).foregroundStyle(.dim).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.raised)
                }
            }
            .frame(width: 44, height: 44).clipShape(Circle())
            VStack(alignment: .leading, spacing: 2) {
                Text(p.name).font(.subheadline.weight(.semibold)).foregroundStyle(.textPrimary)
                Text([p.department == "Acting" ? "Actor" : p.department, p.knownFor.prefix(2).joined(separator: ", ")].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.caption).foregroundStyle(.muted).lineLimit(1)
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }

    private func studioRow(_ s: StudioHit) -> some View {
        HStack(spacing: 12) {
            Group {
                if let url = TMDBImage.url(path: s.logoPath, size: .w185) {
                    AsyncImage(url: url) { phase in phase.image?.resizable().scaledToFit() }.padding(6)
                } else {
                    Text(String(s.name.prefix(2))).font(.titleDisplay(18)).foregroundStyle(Color(hex: 0x1A1206))
                }
            }
            .frame(width: 64, height: 40)
            .background(Color(hex: 0xF3EBDD), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text(s.name).font(.subheadline.weight(.semibold)).foregroundStyle(.textPrimary)
                Text(s.kind == "network" ? "Network · shows" : "Studio · movies and shows").font(.caption).foregroundStyle(.muted)
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }

    private func row(poster: String?, color: String?, title: String, sub: String) -> some View {
        HStack(spacing: 12) {
            PosterView(path: poster, color: color, title: title, size: .w185).frame(width: 40)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(.textPrimary).lineLimit(2)
                Text(sub).font(.caption).foregroundStyle(.muted)
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }

    private func card(_ r: SearchResult) -> DiscoverCard {
        DiscoverCard(kind: r.kind, tmdbId: r.tmdbId, title: r.title, year: r.year, posterPath: r.posterPath, backdropPath: nil, overview: r.overview, score: nil, genres: [], state: .none, libraryId: nil, badge: nil)
    }
}
