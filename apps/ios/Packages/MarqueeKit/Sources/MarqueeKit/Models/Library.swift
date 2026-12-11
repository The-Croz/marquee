import Foundation

/// One title in a Library grid.
public struct LibraryCard: Codable, Hashable, Sendable, Identifiable {
    public var id: Int
    /// "movie" or "series".
    public var kind: String
    public var title: String
    public var year: Int?
    public var posterPath: String?
    public var posterColor: String?
    public var certification: String?
    /// Movies: has a file. Shows: has every aired episode.
    public var complete: Bool
    /// "4K HDR", "1080p", "5 of 8 episodes", "Missing".
    public var badge: String
    public var sizeBytes: Double
    public var addedAt: Int64
    /// Marquee looks for it by itself.
    public var wanted: Bool
    public var looking: Bool
    public var watching: Bool

    public var isMovie: Bool { kind == "movie" }
}

public struct LibraryList: Codable, Hashable, Sendable {
    public var items: [LibraryCard]
}

public struct QualityView: Codable, Hashable, Sendable {
    public var resolution: String?
    public var source: String?
    public var hdr: String?
    public var codec: String?
    public var group: String?
    /// "4K HDR", "1080p".
    public var label: String
}

public struct MediaFileView: Codable, Hashable, Sendable, Identifiable {
    public var id: Int
    public var path: String
    public var sizeBytes: Double
    public var quality: QualityView
    public var addedAt: Int64
}

public struct SearchResult: Codable, Hashable, Sendable, Identifiable {
    public var kind: String
    public var tmdbId: Int
    public var title: String
    public var year: Int?
    public var posterPath: String?
    public var overview: String
    /// The Marquee id when it's already in your library.
    public var libraryId: Int?

    public var id: String { "\(kind)-\(tmdbId)" }
}

public struct SearchResults: Codable, Hashable, Sendable {
    public var results: [SearchResult]
}

public struct ProfileSummary: Codable, Hashable, Sendable, Identifiable {
    public var id: Int
    public var kind: String
    public var key: String
    public var name: String
    public var description: String
    public var titles: Int
}

public struct ProfilesView: Codable, Hashable, Sendable {
    public var profiles: [ProfileSummary]
}

public struct WatchLink: Codable, Hashable, Sendable, Identifiable {
    /// What a Jellyfin app needs to open one title as one person.
    public struct JellyfinRef: Codable, Hashable, Sendable {
        public var serverId: String
        public var itemId: String
        /// The viewer's linked Jellyfin user; without it Swiftfin can't open the title as them.
        public var userId: String?
        public init(serverId: String, itemId: String, userId: String?) {
            self.serverId = serverId
            self.itemId = itemId
            self.userId = userId
        }
    }

    public var server: String
    /// Opens the title in the server's web app.
    public var url: String
    /// Plex: opens the title in the Plex app.
    public var appUrl: String?
    public var jellyfin: JellyfinRef?

    public var id: String { server }

    public init(server: String, url: String, appUrl: String? = nil, jellyfin: JellyfinRef? = nil) {
        self.server = server
        self.url = url
        self.appUrl = appUrl
        self.jellyfin = jellyfin
    }

    /// Where "Watch in…" tries to go, best first: the app, then the web page if the app isn't there.
    public func targets(jellyfinApp: JellyfinApp) -> [URL] {
        var out: [URL] = []
        if let appUrl, let u = URL(string: appUrl) { out.append(u) }
        if server == "Jellyfin", let app = jellyfinApp.url(for: jellyfin) { out.append(app) }
        if let web = URL(string: url) { out.append(web) }
        return out
    }
}

/// Which app "Watch in Jellyfin" opens on this iPhone.
public enum JellyfinApp: String, CaseIterable, Identifiable, Sendable {
    case swiftfin, infuse, browser
    public var id: String { rawValue }
    public var name: String {
        switch self {
        case .swiftfin: "Swiftfin"
        case .infuse: "Infuse"
        case .browser: "Web browser"
        }
    }

    /// Swiftfin opens the title itself (swiftfin://server/user/item/id). Infuse can only be opened, not sent to a title.
    public func url(for ref: WatchLink.JellyfinRef?) -> URL? {
        switch self {
        case .swiftfin:
            guard let ref, let user = ref.userId else { return nil }
            return URL(string: "swiftfin://\(ref.serverId)/\(user)/item/\(ref.itemId)")
        case .infuse:
            return URL(string: "infuse://")
        case .browser:
            return nil
        }
    }
}

public struct WatchLinks: Codable, Hashable, Sendable {
    public var links: [WatchLink]
}
