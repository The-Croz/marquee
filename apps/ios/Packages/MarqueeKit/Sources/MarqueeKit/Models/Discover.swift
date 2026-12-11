import Foundation

/// Where a title stands for the person looking at it.
public enum CardState: WireString {
    case inLibrary, downloading, pending, approved, declined, none
    case unknown(String)

    public init(wire: String) {
        switch wire {
        case "in_library": self = .inLibrary
        case "downloading": self = .downloading
        case "pending": self = .pending
        case "approved": self = .approved
        case "declined": self = .declined
        case "none": self = .none
        default: self = .unknown(wire)
        }
    }

    public var wire: String {
        switch self {
        case .inLibrary: "in_library"
        case .downloading: "downloading"
        case .pending: "pending"
        case .approved: "approved"
        case .declined: "declined"
        case .none: "none"
        case .unknown(let text): text
        }
    }
}

public struct DiscoverCard: Codable, Hashable, Sendable, Identifiable {
    public var kind: String
    public var tmdbId: Int
    public var title: String
    public var year: Int?
    public var posterPath: String?
    public var backdropPath: String?
    public var overview: String
    public var score: Double?
    public var genres: [String]
    public var state: CardState
    public var libraryId: Int?
    /// "New", "Coming", "Trending".
    public var badge: String?

    public var id: String { "\(kind)-\(tmdbId)" }
    public var isMovie: Bool { kind == "movie" }

    public init(kind: String, tmdbId: Int, title: String, year: Int?, posterPath: String?, backdropPath: String?, overview: String, score: Double?, genres: [String], state: CardState, libraryId: Int?, badge: String?) {
        self.kind = kind
        self.tmdbId = tmdbId
        self.title = title
        self.year = year
        self.posterPath = posterPath
        self.backdropPath = backdropPath
        self.overview = overview
        self.score = score
        self.genres = genres
        self.state = state
        self.libraryId = libraryId
        self.badge = badge
    }
}

extension DiscoverCard {
    /// A request as a title that can be opened. The rest (the story, the artwork) comes with the title's information.
    public init(request r: RequestView) {
        self.init(kind: r.kind.wire, tmdbId: r.tmdbId, title: r.title, year: r.year, posterPath: r.posterPath, backdropPath: nil, overview: "", score: nil, genres: [], state: .none, libraryId: nil, badge: nil)
    }
}

public struct DiscoverRow: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var title: String
    public var subtitle: String?
    public var items: [DiscoverCard]
}

public struct ServiceChip: Codable, Hashable, Sendable, Identifiable {
    public var key: String
    public var name: String

    public var id: String { key }
}

public struct DiscoverPage: Codable, Hashable, Sendable {
    public var type: String
    public var service: String
    public var services: [ServiceChip]
    public var hero: [DiscoverCard]
    public var rows: [DiscoverRow]
    public var genres: [String]
    public var genre: String?
}

public struct DiscoverSearchResults: Codable, Hashable, Sendable {
    public var results: [DiscoverCard]
}

public struct TitleDetails: Codable, Hashable, Sendable {
    public struct Release: Codable, Hashable, Sendable {
        public var kind: String
        public var date: String
    }

    public struct HomeRelease: Codable, Hashable, Sendable {
        public var date: String
        public var known: Bool
    }

    public var releaseDate: String?
    /// False for a movie not out yet, or a show whose first episode hasn't aired.
    public var released: Bool
    public var releases: [Release]
    public var status: String?
    public var score: Double?
    public var votes: Int
    public var directors: [String]
    public var networks: [String]
    public var seasonCount: Int?
    public var episodeCount: Int?
    public var nextAirDate: String?
    /// "announced", "cinemas" or "out".
    public var stage: String
    public var homeRelease: HomeRelease?
}

public struct CastMember: Codable, Hashable, Sendable, Identifiable {
    public var id: Int?
    public var name: String
    public var character: String?
    public var profilePath: String?

    public var key: String { "\(id ?? 0)-\(name)" }
}

public struct SeasonState: Codable, Hashable, Sendable, Identifiable {
    public var season: Int
    public var episodeCount: Int
    public var state: CardState

    public var id: Int { season }
}

public struct DiscoverTitle: Codable, Hashable, Sendable {
    public struct Provider: Codable, Hashable, Sendable {
        public var name: String
        public var logoPath: String?
    }

    public struct Ratings: Codable, Hashable, Sendable {
        public struct Score: Codable, Hashable, Sendable {
            public var score: Double
            public var votes: Int
        }

        public var tmdb: Score?
        public var imdb: Score?
        public var rottenTomatoes: Int?
        public var metacritic: Int?
    }

    public struct Collection: Codable, Hashable, Sendable {
        public var tmdbId: Int
        public var name: String
    }

    public var details: TitleDetails
    public var card: DiscoverCard
    public var tagline: String?
    public var runtime: Int?
    public var certification: String?
    public var genres: [String]
    /// A YouTube video key.
    public var trailerKey: String?
    public var cast: [CastMember]
    public var providers: [String]
    public var watchOn: [Provider]
    public var ratings: Ratings
    public var seasons: [SeasonState]
    public var similar: DiscoverRow?
    /// This person's own open request for it.
    public var request: RequestView?
    public var canRequest: Bool
    /// Plain words for why not.
    public var note: String?
    public var collection: Collection?
}

public struct SeasonPreview: Codable, Hashable, Sendable {
    public struct Episode: Codable, Hashable, Sendable, Identifiable {
        public var episode: Int
        public var title: String?
        public var airDate: String?
        public var overview: String?
        public var aired: Bool

        public var id: Int { episode }
    }

    public var season: Int
    public var episodes: [Episode]
}

// MARK: Calendar

public struct CalendarItem: Codable, Hashable, Sendable, Identifiable {
    public var kind: String
    public var seriesId: Int?
    public var movieId: Int?
    public var show: String
    public var posterPath: String?
    public var season: Int
    public var episode: Int
    public var title: String?
    public var airDate: String
    /// have, downloading, missing, coming or not_watched (the show isn't Wanted).
    public var state: String
    /// What happens next, in plain words.
    public var note: String

    public var id: String { "\(kind)-\(seriesId ?? movieId ?? 0)-\(season)-\(episode)-\(airDate)" }
}

public struct CalendarView: Codable, Hashable, Sendable {
    public var from: String
    public var to: String
    public var today: String
    public var items: [CalendarItem]
}

/// What Discover shows one person: services they've hidden, and trailers.
public struct DiscoverPrefs: Codable, Hashable, Sendable {
    public var hiddenServices: [String]
    public var trailers: Bool
    /// Every service there is a chip for (sent back with the person's choices).
    public var all: [ServiceChip]?

    public init(hiddenServices: [String], trailers: Bool, all: [ServiceChip]? = nil) {
        self.hiddenServices = hiddenServices
        self.trailers = trailers
        self.all = all
    }
}

// MARK: Search by person, studio, network and genre

public struct PersonHit: Codable, Hashable, Sendable, Identifiable {
    public var id: Int
    public var name: String
    public var profilePath: String?
    public var department: String?
    public var knownFor: [String]
}

public struct StudioHit: Codable, Hashable, Sendable, Identifiable {
    /// "company" (a studio) or "network".
    public var kind: String
    public var id: Int
    public var name: String
    public var logoPath: String?
    public var key: String { "\(kind)-\(id)" }
}

public struct FindResult: Codable, Hashable, Sendable {
    public var people: [PersonHit]
    public var studios: [StudioHit]
    public var genres: [String]
    public init(people: [PersonHit] = [], studios: [StudioHit] = [], genres: [String] = []) {
        self.people = people
        self.studios = studios
        self.genres = genres
    }
}

/// A studio's, network's or genre's titles.
public struct BrowsePage: Codable, Hashable, Sendable {
    public var by: String
    public var value: String
    public var heading: String
    public var logoPath: String?
    public var type: String
    public var cards: [DiscoverCard]
    public var page: Int
    public var more: Bool
}

/// One of a person's titles, with their part.
public struct PersonCredit: Decodable, Hashable, Sendable, Identifiable {
    public var card: DiscoverCard
    public var role: String?
    public var id: String { card.id }
    enum Keys: String, CodingKey { case role }
    public init(from decoder: any Decoder) throws {
        card = try DiscoverCard(from: decoder)
        role = try decoder.container(keyedBy: Keys.self).decodeIfPresent(String.self, forKey: .role)
    }
}

/// An actor, director or producer, and what they've been in.
public struct PersonDetail: Decodable, Hashable, Sendable {
    public var id: Int
    public var name: String
    public var profilePath: String?
    public var biography: String?
    public var birthday: String?
    public var deathday: String?
    public var placeOfBirth: String?
    public var knownFor: String?
    public var credits: [PersonCredit]
}
