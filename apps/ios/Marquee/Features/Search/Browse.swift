import MarqueeKit
import SwiftUI

/// An actor, director or producer, opened from search or a title's cast.
struct PersonRoute: Hashable {
    var id: Int
    var name: String
}

/// A studio's, network's or genre's titles. `by` is "company", "network" or "genre".
struct BrowseRoute: Hashable {
    var by: String
    var value: String
    var title: String
}

extension View {
    /// Every screen a tab can push: titles, people, studios and genres.
    func marqueeDestinations() -> some View {
        navigationDestination(for: TitleRoute.self) { TitleView(route: $0) }
            .navigationDestination(for: PersonRoute.self) { PersonScreen(route: $0) }
            .navigationDestination(for: BrowseRoute.self) { BrowseScreen(route: $0) }
    }
}

/// Posters in a grid: ones in the library open their page, the rest open the ask-for-it sheet.
struct CardGrid: View {
    let cards: [DiscoverCard]
    var roles: [String: String] = [:]
    @State private var opened: DiscoverCard?

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10, alignment: .top), count: 3), spacing: 14) {
            ForEach(cards) { card in
                Group {
                    if let id = card.libraryId {
                        NavigationLink(value: TitleRoute(kind: card.isMovie ? .movie : .show, id: id)) { tile(card) }
                    } else {
                        Button { opened = card } label: { tile(card) }
                    }
                }
                .buttonStyle(.plain)
            }
        }
        .sheet(item: $opened) { DiscoverTitleSheet(card: $0) }
    }

    private func tile(_ c: DiscoverCard) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            PosterView(path: c.posterPath, color: nil, title: c.title)
                .overlay(alignment: .topLeading) {
                    if c.state == .inLibrary {
                        Image(systemName: "checkmark.circle.fill").font(.footnote).foregroundStyle(.readyTeal).padding(6)
                    }
                }
            Text(c.title).font(.caption.weight(.semibold)).foregroundStyle(.textPrimary).lineLimit(1)
            Text(roles[c.id] ?? [c.isMovie ? "Movie" : "Show", c.year.map(String.init)].compactMap { $0 }.joined(separator: " · "))
                .font(.caption2).foregroundStyle(.muted).lineLimit(1)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(c.title), \(c.isMovie ? "movie" : "show")\(c.state == .inLibrary ? ", in your library" : "")")
    }
}

struct PersonScreen: View {
    let route: PersonRoute
    @Environment(AppModel.self) private var app
    @State private var person = Loader<PersonDetail>()
    @State private var filter = "all"

    var body: some View {
        LoadedView(loader: person, retry: { Task { await load() } }) { p in
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(alignment: .bottom, spacing: 16) {
                        Group {
                            if let url = TMDBImage.url(path: p.profilePath, size: .w342) {
                                AsyncImage(url: url) { phase in if let i = phase.image { i.resizable().scaledToFill() } else { Color.raised } }
                            } else { Color.raised }
                        }
                        .frame(width: 110, height: 165).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                        VStack(alignment: .leading, spacing: 4) {
                            if let k = p.knownFor { Text(k == "Acting" ? "Actor" : k).font(.footnote).foregroundStyle(.soft) }
                            Text(p.name).font(.titleDisplay(34)).foregroundStyle(.textPrimary)
                            if let b = p.birthday { Text("Born \(b)\(p.placeOfBirth.map { " · \($0)" } ?? "")").font(.caption).foregroundStyle(.muted) }
                        }
                    }
                    if let bio = p.biography, !bio.isEmpty {
                        Text(bio).font(.subheadline).foregroundStyle(.soft).lineLimit(6)
                    }
                    Picker("Show", selection: $filter) {
                        Text("All").tag("all")
                        Text("Movies").tag("movie")
                        Text("Shows").tag("series")
                    }
                    .pickerStyle(.segmented)
                    let credits = p.credits.filter { filter == "all" || $0.card.kind == filter }
                    CardGrid(cards: credits.map(\.card), roles: Dictionary(credits.compactMap { c in c.role.map { (c.id, $0) } }, uniquingKeysWith: { a, _ in a }))
                }
                .padding(16)
            }
        }
        .background(.ink)
        .navigationTitle(route.name)
        .navigationBarTitleDisplayMode(.inline)
        .task { if person.value == nil { await load() } }
    }

    private func load() async {
        await person.run(app) { () async throws(MarqueeError) -> PersonDetail in try await app.client.get("/api/discover/person/\(route.id)") }
    }
}

/// What a studio, network or genre has, most popular first, a page at a time.
struct BrowseScreen: View {
    let route: BrowseRoute
    @Environment(AppModel.self) private var app
    @State private var pages: [BrowsePage] = []
    @State private var problem: String?
    @State private var loading = false
    @State private var type = "all"

    private var cards: [DiscoverCard] {
        var seen = Set<String>()
        return pages.flatMap(\.cards).filter { seen.insert($0.id).inserted }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let logo = pages.first?.logoPath, let url = TMDBImage.url(path: logo, size: .w342) {
                    AsyncImage(url: url) { phase in phase.image?.resizable().scaledToFit() }
                        .frame(height: 60).padding(12).frame(maxWidth: .infinity)
                        .background(Color(hex: 0xF3EBDD), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                if route.by != "network" {
                    Picker("Show", selection: $type) {
                        Text("All").tag("all")
                        Text("Movies").tag("movie")
                        Text("Shows").tag("series")
                    }
                    .pickerStyle(.segmented)
                }
                if let problem {
                    MessageView(title: problem, detail: "", actionTitle: "Try again") { Task { await load(reset: true) } }
                } else if pages.isEmpty && loading {
                    ProgressView().tint(.amber).frame(maxWidth: .infinity).padding(.top, 40)
                } else if !pages.isEmpty && cards.isEmpty {
                    MessageView(title: "Nothing to show here yet.", detail: "")
                }
                CardGrid(cards: cards)
                if pages.last?.more == true {
                    Button { Task { await load(reset: false) } } label: {
                        if loading { ProgressView().tint(.amber) } else { Text("Show more") }
                    }
                    .buttonStyle(QuietButtonStyle())
                    .disabled(loading)
                }
            }
            .padding(16)
        }
        .background(.ink)
        .navigationTitle(pages.first?.heading ?? route.title)
        .navigationBarTitleDisplayMode(.inline)
        .task(id: type) { await load(reset: true) }
    }

    private func load(reset: Bool) async {
        loading = true
        defer { loading = false }
        let page = reset ? 1 : (pages.last?.page ?? 0) + 1
        var q = URLComponents()
        q.queryItems = [.init(name: "by", value: route.by), .init(name: "value", value: route.value), .init(name: "type", value: type), .init(name: "page", value: String(page))]
        do {
            let p: BrowsePage = try await app.client.get("/api/discover/browse?\(q.percentEncodedQuery ?? "")")
            pages = reset ? [p] : pages + [p]
            problem = nil
        } catch {
            if case .signedOut = error { app.handle(error); return }
            if case .cancelled = error { return }
            problem = error.fullText
        }
    }
}
