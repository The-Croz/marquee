import Foundation
import Testing
@testable import MarqueeKit

@Suite struct SearchAndLinksTests {
    @Test func findAndBrowseDecode() throws {
        let f = try Fixture.decode(FindResult.self, "discover-find")
        #expect(f.people.first?.name == "A. Actor")
        #expect(f.studios.contains { $0.kind == "network" && $0.name == "Apple TV+" })
        let b = try Fixture.decode(BrowsePage.self, "discover-browse")
        #expect(b.heading == "Drama")
        #expect(!b.cards.isEmpty)
    }

    @Test func detailsSayWhetherWantedSearches() throws {
        #expect(try Fixture.decode(MovieDetail.self, "movie-detail").autoSearch == false)
        #expect(try Fixture.decode(ShowDetail.self, "show-detail").autoSearch == false)
    }

    @Test func copiesCarryReleaseDetails() throws {
        let r = try Fixture.decode(CopiesResult.self, "copies")
        #expect(r.sources?.isEmpty == false)
        #expect(r.copies.allSatisfy { $0.details != nil })
    }

    @Test func plexOpensTheAppThenTheWeb() {
        let link = WatchLink(server: "Plex", url: "https://app.plex.tv/desktop/#!/server/m/details", appUrl: "plex://preplay/?metadataKey=%2Flibrary%2Fmetadata%2F5&server=m")
        #expect(link.targets(jellyfinApp: .swiftfin).map(\.absoluteString) == ["plex://preplay/?metadataKey=%2Flibrary%2Fmetadata%2F5&server=m", "https://app.plex.tv/desktop/#!/server/m/details"])
    }

    @Test func jellyfinFollowsThePickedApp() {
        let ref = WatchLink.JellyfinRef(serverId: "srv", itemId: "item1", userId: "usr")
        let link = WatchLink(server: "Jellyfin", url: "https://jf.example.com/web/#/details?id=item1", jellyfin: ref)
        #expect(link.targets(jellyfinApp: .swiftfin).first?.absoluteString == "swiftfin://srv/usr/item/item1")
        #expect(link.targets(jellyfinApp: .infuse).first?.absoluteString == "infuse://")
        #expect(link.targets(jellyfinApp: .browser).map(\.absoluteString) == ["https://jf.example.com/web/#/details?id=item1"])
        // Not linked to a Jellyfin user: Swiftfin can't open it as them, so the web page it is.
        let unlinked = WatchLink(server: "Jellyfin", url: "https://jf.example.com/x", jellyfin: .init(serverId: "srv", itemId: "item1", userId: nil))
        #expect(unlinked.targets(jellyfinApp: .swiftfin).map(\.absoluteString) == ["https://jf.example.com/x"])
    }
}
