// Types shared by the server and the web app. Keep this file free of runtime
// dependencies so both sides can import it.

export type Role = 'admin' | 'member' | 'kid';

export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  linked: { plex: boolean; oidc: boolean; password: boolean; jellyfin: boolean };
  /** Their picture (from Plex, else single sign-on), served by Marquee; null shows their initial. */
  avatar: string | null;
}

/** Posters for the sign-in screen's wall: popular titles from TMDB, never what's in your library. */
export interface SignInWall {
  posters: string[];
}

export interface AuthStatus {
  /** True until the first admin account exists. */
  setupRequired: boolean;
  providers: {
    password: true;
    oidc: { enabled: boolean; name: string };
    plex: { enabled: boolean };
    /** True once Jellyfin is connected under Settings → Services. */
    jellyfin: { enabled: boolean };
  };
  user: SessionUser | null;
  /** Running version, e.g. "1.2.0" or "main-f00a740". */
  version: string;
}

export interface ApiError {
  error: string;
  message: string;
}

export interface PlexPinStart {
  /** Opaque id for polling /api/auth/plex/check. */
  flowId: string;
  authUrl: string;
}

/** What the iPhone app sends to say which phone is signing in. */
export interface AppDeviceInput {
  id: string;
  name: string;
  kind: 'ios';
}

/** The answer to an app sign-in: the token goes in the body, not a cookie. */
export interface AppSignIn {
  token: string;
  user: SessionUser;
}

/** A phone signed in to Marquee (Settings → Account → Your phones). */
export interface DeviceView {
  id: string;
  name: string;
  kind: 'ios';
  lastSeenAt: number;
  signedIn: boolean;
  current: boolean;
  /** This phone gets push notifications from Marquee. */
  push: boolean;
}

export type PlexPinCheck =
  | { status: 'pending' }
  | { status: 'ok'; user: SessionUser; token?: string }
  | { status: 'denied'; message: string }
  | { status: 'expired' };

export interface UserSummary extends SessionUser {
  email: string | null;
  plexUsername: string | null;
  jellyfinUsername: string | null;
  createdAt: number;
  lastLoginAt: number | null;
  /** Their requests go straight through (kids: only titles for kids). */
  skipApproval: boolean;
  /** Most requests in 7 days; 0 means no limit. */
  weeklyLimit: number;
}

/** How many more requests someone can make this week. */
export interface RequestAllowance {
  /** 0 means no limit. */
  limit: number;
  used: number;
  left: number | null;
  /** When the oldest request in the week stops counting, if they're at the limit. */
  nextAt: number | null;
  /** Their requests skip approval (for kids, only titles for kids). */
  skipApproval: boolean;
}

// ---- Home screen (sample data until Milestones 1-6 land) ----

/** Home: what's happening, what needs you, what's new and what's next. Everything here is real. */
export interface HomeData {
  /** Admins: what needs a person, most urgent first. Empty when all is well. */
  needsYou: HomeAttention[];
  /** Admins: who is watching right now, from Plex and Jellyfin. */
  watching: NowPlayingView[];
  /** Admins: downloads on their way, closest to done first. */
  onItsWay: HomeDownload[];
  /** Members and kids: their own requests that aren't in the library yet. */
  myRequests: RequestView[];
  /** The newest requests, whatever their state (admins: everyone's; others: their own). */
  recentRequests: RequestView[];
  /** The newest titles in the library (kids: only ones for them). */
  recent: HomeTitle[];
  /** Episodes airing and Wanted movies coming out in the next 7 days. `href` is the title’s page. */
  upcoming: { day: string; title: string; note: string; href?: string; posterPath?: string | null; backdropPath?: string | null }[];
  /** One quiet line of library numbers. `to` is where each one leads. */
  stats: { label: string; value: string; to?: string }[];
  /** The banner's slides, in the order they take turns. Empty when there's nothing to show. */
  heroes: HomeHero[];
  /** The first slide, for app versions from before the banner rotated. */
  hero: HomeHero | null;
  /** Admins on a new install: the "Get set up" checklist. Null once every step that isn't optional is done. */
  setup: SetupStep[] | null;
}

export interface SetupStep {
  key: 'tmdb' | 'scan' | 'downloader' | 'sources' | 'mediaServer' | 'people';
  title: string;
  /** Why it matters, in one line. */
  detail: string;
  to: string;
  done: boolean;
  optional?: boolean;
}

export interface HomeHero {
  kind: 'ready' | 'arrived' | 'aired' | 'coming' | 'picked' | 'unwatched' | 'random';
  /** "Ready to watch · you asked for it", "Recently added · today", "Coming Fri" */
  eyebrow: string;
  title: string;
  chips: string[];
  href: string | null;
  /** A suggestion that may not be in the library: open it in Discover when there's no href. */
  discover: { kind: 'movie' | 'series'; tmdbId: number } | null;
  backdropPath: string | null;
  posterPath: string | null;
  /** The poster's main colour, for the glow behind it. */
  color: string | null;
  /** Always null now (kept for older app versions). */
  progress: number | null;
  /** One more line: "Season 2, episode 4", "Movie · 4K". */
  note: string | null;
  /** About the title, when Marquee knows it. */
  year: number | null;
  /** US age rating, "PG-13", "TV-MA". */
  rating: string | null;
  /** Minutes (movies). */
  runtime: number | null;
  genres: string[];
  /** TMDB's 0–10 review score and how many votes it's from. */
  score: number | null;
  votes: number | null;
  overview: string | null;
  /** "Movie" or "Show · 3 seasons", "Ended". */
  kindLabel: string | null;
}

export interface HomeAttention {
  key: string;
  /** problem: something broke · attention: someone is waiting on you */
  tone: 'problem' | 'attention';
  title: string;
  /** What it means, or when it tries again by itself. */
  detail: string | null;
  posterPath?: string | null;
  /** Where to fix it. */
  to: string;
  action: string;
  /** A request that can be approved right here. */
  approveId?: number;
}

export interface HomeDownload {
  id: number;
  title: string;
  href: string | null;
  posterPath: string | null;
  /** 0–100 */
  percent: number;
  /** "Downloading · 4.2 MB/s · about 12 min left" */
  label: string;
}

export interface HomeTitle {
  title: string;
  /** "Movie · 4K" or "S2 E7 · 1080p" */
  sub: string;
  posterPath: string | null;
  /** The poster's main colour, `#rrggbb`, once Marquee has picked it. */
  posterColor: string | null;
  href: string;
  addedAt: number;
}

// ---- Settings → Services ----

export interface ServicesView {
  tmdb: { configured: boolean; fromEnvironment: boolean };
  /** Streaming Availability key for real Top 10s (never sent back). */
  streamingTop: { configured: boolean };
  /** MDBList key for IMDb, Rotten Tomatoes and Metacritic scores (never sent back). */
  mdblist: { configured: boolean };
  radarr: { url: string | null; configured: boolean };
  sonarr: { url: string | null; configured: boolean };
  moviesRoot: string;
  tvRoot: string;
  /** Name patterns for files Marquee puts in the library. */
  naming: { movie: string; tv: string; defaultMovie: string; defaultTv: string };
  plex: MediaServerView;
  jellyfin: MediaServerView;
}

/** A Plex or Jellyfin server Marquee asks to scan. The token or key is never sent back. */
export interface MediaServerView {
  url: string | null;
  configured: boolean;
  /** Picked library ids; null means Marquee picks. */
  movieLibrary: string | null;
  tvLibrary: string | null;
  /** Jellyfin: the address people open it at, for "Watch in Jellyfin" (null = the one above). */
  publicUrl: string | null;
  /** Plex: labels on requested titles. */
  labels?: PlexLabelSettings;
}

/** Plex labels on requested titles, once they're in Plex. */
export interface PlexLabelSettings {
  on: boolean;
  /** The label every requested title gets ("Requested"). */
  text: string;
  /** Also label it with the name of each person who asked. */
  requester: boolean;
}

/** "Watch in Plex": where a library title opens in a media server's own app. */
export interface WatchLink {
  server: 'Plex' | 'Jellyfin';
  /** Opens the title in the server's web app. */
  url: string;
  /** Plex: opens the title in the Plex iPhone app (plex://preplay). */
  appUrl: string | null;
  /** Jellyfin: what an iPhone app such as Swiftfin needs to open the title. `userId` is the viewer's linked Jellyfin user, if any. */
  jellyfin: { serverId: string; itemId: string; userId: string | null } | null;
}

export interface MediaLibraryView {
  id: string;
  name: string;
  kind: 'movie' | 'tv' | 'other';
  locations: string[];
}

export interface MediaLibrariesResult {
  libraries: MediaLibraryView[];
  /** What Marquee would scan for movies and TV with the current choices. */
  picked: { movie: string | null; tv: string | null };
}

export interface ServicesUpdate {
  tmdbApiKey?: string | null;
  streamingTopKey?: string | null;
  mdblistKey?: string | null;
  radarrUrl?: string | null;
  radarrApiKey?: string | null;
  sonarrUrl?: string | null;
  sonarrApiKey?: string | null;
  moviesRoot?: string;
  tvRoot?: string;
  /** "" puts it back to the default. */
  moviePattern?: string;
  tvPattern?: string;
  plexUrl?: string | null;
  plexToken?: string | null;
  plexMovieLibrary?: string | null;
  plexTvLibrary?: string | null;
  jellyfinUrl?: string | null;
  jellyfinApiKey?: string | null;
  jellyfinMovieLibrary?: string | null;
  jellyfinTvLibrary?: string | null;
  /** "" means use the address above. */
  jellyfinPublicUrl?: string | null;
  plexLabels?: Partial<PlexLabelSettings>;
}

export interface ServiceTestResult {
  ok: boolean;
  message: string;
}

// ---- Settings → Downloader (qBittorrent) ----

export type DownloaderState =
  | 'not_set_up'
  | 'working'
  | 'unreachable'
  | 'password_refused'
  | 'banned'
  | 'needs_password'
  | 'not_qbittorrent'
  | 'too_old'
  | 'no_internet'
  | 'firewalled'
  | 'error';

export interface DownloaderView {
  url: string | null;
  username: string;
  /** Whether a password is saved. The password itself is never sent back. */
  hasPassword: boolean;
  category: string;
  /** Hours without progress before a download counts as stuck. */
  stuckHours: number;
  /** Hours without progress before Marquee tries another copy by itself. */
  giveUpHours: number;
  /** Try another copy by itself (after giveUpHours, or when a download looks fake). */
  tryAnother: boolean;
  /** When qBittorrent sees the download folder under another name than Marquee does. */
  folderPairs: { from: string; to: string }[];
  /** Keep sharing until this ratio (0 = no ratio limit)… */
  seedRatio: number;
  /** …or for this many days (0 = no time limit), whichever comes first. */
  seedDays: number;
  /** Private sites keep sharing with no limit unless their Source has its own rule. */
  privateKeepSharing: boolean;
  /** Remove a download from qBittorrent once it's in the library and has shared enough. */
  removeWhenShared: boolean;
  /** A copy needs at least this many people sharing it to be picked (1 = anyone at all). */
  minSeeders: number;
}

export interface DownloaderUpdate {
  url?: string | null;
  username?: string;
  /** Omit to keep the saved one; null clears it. */
  password?: string | null;
  category?: string;
  stuckHours?: number;
  giveUpHours?: number;
  tryAnother?: boolean;
  folderPairs?: { from: string; to: string }[];
  seedRatio?: number;
  seedDays?: number;
  privateKeepSharing?: boolean;
  removeWhenShared?: boolean;
  minSeeders?: number;
}

export interface DownloaderHealth {
  state: DownloaderState;
  /** Working well enough to download (firewalled still downloads). */
  ok: boolean;
  label: string;
  /** What to do about it, or null when nothing needs doing. */
  fix: string | null;
  /** The specific error, if any. */
  detail: string | null;
  checkedAt: number;
  version?: string;
  /** qBittorrent's default save folder, as qBittorrent sees it. */
  savePath?: string;
  freeSpace?: number | null;
  /** Whether Marquee's category already exists in qBittorrent (it's made on the first download). */
  categoryExists?: boolean;
}

// ---- Settings → Sources ----

/** Health of a Source, in words the UI shows as-is via `stateLabel`. */
export type SourceState = 'unchecked' | 'working' | 'paused' | 'unreachable' | 'key_refused' | 'sign_in_failed' | 'slowed_down' | 'set_aside' | 'blocked' | 'not_a_feed' | 'not_supported' | 'error';

export interface SourceView {
  id: number;
  name: string;
  /** feed: a Torznab address (often through Prowlarr) · site: Marquee searches the site itself */
  kind: 'feed' | 'site';
  /** For sites: which one, its name in the catalogue, and its settings (secrets hidden). */
  siteId: string | null;
  siteName: string | null;
  siteSettings: SiteSettingsView | null;
  /** Brought over from Prowlarr, so "Put back" can undo it. */
  canPutBack: boolean;
  /** The Torznab address. Never includes the key. */
  url: string;
  hasKey: boolean;
  enabled: boolean;
  priority: number;
  private: boolean;
  forMovies: boolean;
  forTv: boolean;
  minSeeders: number;
  dailyLimit: number;
  /** Its own seeding rule; null uses the default. 0 means no limit for that part. */
  seedRatio: number | null;
  seedDays: number | null;
  minGapMs: number;
  timeoutSeconds: number;
  fromProwlarr: boolean;
  state: SourceState;
  stateLabel: string;
  /** What happened last time, when it failed. */
  stateMessage: string | null;
  /** What to do about it. */
  fix: string | null;
  /** While failing: when Marquee tries again by itself. */
  retryAt: number | null;
  checkedAt: number | null;
  /** e.g. "Searches by TMDB, IMDb ID, so matches are exact." Null until checked. */
  searchesById: string | null;
  week: { calls: number; failures: number; avgMs: number | null; searchesToday: number };
}

export interface SourcesView {
  sources: SourceView[];
  prowlarr: { url: string | null; linked: boolean; syncedAt: number | null; syncMessage: string | null };
}

export interface SourceInput {
  name: string;
  url: string;
  apiKey?: string;
}

export interface SourceUpdate {
  name?: string;
  url?: string;
  apiKey?: string;
  enabled?: boolean;
  priority?: number;
  forMovies?: boolean;
  forTv?: boolean;
  minSeeders?: number;
  dailyLimit?: number;
  seedRatio?: number | null;
  seedDays?: number | null;
  minGapMs?: number;
  timeoutSeconds?: number;
}

export interface SourceCheckResult {
  ok: boolean;
  state: SourceState;
  message: string;
}

export interface ProwlarrSyncResult {
  ok: boolean;
  message: string;
  added: string[];
  updated: string[];
  removed: string[];
  skipped: { name: string; reason: string }[];
}

// ---- Library ----

export interface ScanStatusView {
  running: boolean;
  phase: 'idle' | 'preparing' | 'movies' | 'shows' | 'cleanup' | 'done' | 'failed';
  startedAt: number | null;
  finishedAt: number | null;
  processed: number;
  total: number;
  matched: number;
  unmatched: number;
  /** Files this scan couldn't find any more (now on the missing list), and ones it found under a new name or folder. */
  missing: number;
  moved: number;
  warnings: string[];
  error: string | null;
}

/** A file that disappeared from the library folders (Library care → Missing files). */
export interface MissingFileView {
  id: number;
  kind: 'movie' | 'episode';
  /** The movie, or the show. */
  title: string;
  /** Which episodes, like "S01E02", for a show. */
  detail: string | null;
  href: string;
  posterPath: string | null;
  /** Where it was. */
  path: string;
  name: string;
  sizeBytes: number;
  resolution: string | null;
  missingSince: number;
}

export interface QualityView {
  resolution: string | null;
  source: string | null;
  hdr: string | null;
  codec: string | null;
  group: string | null;
  /** e.g. "4K HDR", "1080p", "720p" */
  label: string;
}

export interface LibraryCard {
  id: number;
  kind: 'movie' | 'series';
  title: string;
  year: number | null;
  posterPath: string | null;
  /** The poster's main colour, `#rrggbb`, once Marquee has picked it. */
  posterColor: string | null;
  certification: string | null;
  /** Movies: has a file. Shows: has every aired episode. */
  complete: boolean;
  /** "4K HDR", "1080p", "5 of 8 episodes" … */
  badge: string;
  sizeBytes: number;
  addedAt: number;
  /** You want Marquee to look for it. */
  wanted: boolean;
  /** Something is missing and Marquee is looking for it (a Wanted movie with no file; a show with Wanted episodes that are out but not on disk). */
  looking: boolean;
  /** Marquee watches for what comes next: a show's new episodes, or a better copy of a movie you have. */
  watching: boolean;
}

/** A show's Wanted episodes as they were, so a "which episodes" change to several shows can be undone. */
export interface ShowWantedSnapshot {
  seriesId: number;
  monitored: boolean;
  wantNew: boolean;
  /** Episode ids that were Wanted. */
  wantedEpisodes: number[];
}

export interface MediaFileView {
  id: number;
  path: string;
  sizeBytes: number;
  quality: QualityView;
  addedAt: number;
}

export interface MovieDetail {
  id: number;
  /** Automatic searching is on for this kind: Wanted means Marquee searches and downloads by itself. Off, you pick copies. */
  autoSearch: boolean;
  tmdbId: number;
  imdbId: string | null;
  title: string;
  year: number | null;
  overview: string | null;
  posterPath: string | null;
  posterColor: string | null;
  backdropPath: string | null;
  runtime: number | null;
  certification: string | null;
  genres: string[];
  path: string | null;
  monitored: boolean;
  profile: string;
  /** You picked the profile yourself; the profile rules leave it alone. */
  profileByHand: boolean;
  addedAt: number;
  files: MediaFileView[];
}

export interface EpisodeView {
  episode: number;
  title: string | null;
  airDate: string | null;
  aired: boolean;
  /** Wanted (only counts while the show is wanted). */
  wanted: boolean;
  file: MediaFileView | null;
}

/** One episode up close (admins): its files and the downloads in qBittorrent that hold it. */
export interface EpisodeDetailView {
  seriesId: number;
  season: number;
  episode: number;
  title: string | null;
  airDate: string | null;
  overview: string | null;
  aired: boolean;
  wanted: boolean;
  files: (MediaFileView & {
    name: string;
    /** Other episodes in the same file (a two-episode file). */
    otherEpisodes: number[];
    /** A hardlink shared with a download, so setting it aside frees no space until that download goes. */
    shared: boolean;
  })[];
  torrents: {
    hash: string;
    name: string;
    /** Marquee follows it; otherwise another app (Sonarr) sent it and Marquee found it by the shared file. */
    followed: boolean;
    inDownloader: boolean;
    /** Holds more than this episode: removing it stops sharing all of them (library files stay). */
    wholeSeason: boolean;
  }[];
  downloaderNote: string | null;
}

export interface RemoveEpisodeInput {
  stopWanting: boolean;
  torrents: string[];
}

export interface SeasonView {
  season: number;
  have: number;
  aired: number;
  total: number;
  episodes: EpisodeView[];
}

export interface ShowDetail {
  id: number;
  /** Automatic searching is on for this kind: Wanted means Marquee searches and downloads by itself. Off, you pick copies. */
  autoSearch: boolean;
  tmdbId: number;
  tvdbId: number | null;
  title: string;
  year: number | null;
  overview: string | null;
  posterPath: string | null;
  posterColor: string | null;
  backdropPath: string | null;
  status: string | null;
  network: string | null;
  certification: string | null;
  genres: string[];
  path: string | null;
  monitored: boolean;
  profile: string;
  /** You picked the profile yourself; the profile rules leave it alone. */
  profileByHand: boolean;
  addedAt: number;
  sizeBytes: number;
  seasons: SeasonView[];
}

export interface UnmatchedItem {
  id: number;
  kind: 'movie' | 'series';
  path: string;
  folder: string;
  parsedTitle: string | null;
  parsedYear: number | null;
  reason: string | null;
  candidates: { tmdbId: number; title: string; year: number | null; posterPath: string | null }[];
}

export interface SearchResult {
  kind: 'movie' | 'series';
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  overview: string;
  /** Marquee id if it's already in your library */
  libraryId: number | null;
}

// ---------------------------------------------------------------- Settings → Quality (profiles)

export type ProfileKind = 'movie' | 'tv';
export type ProfileDefaultSlot = 'movie' | 'tv' | 'kids';
/** Where a profile's rules come from. */
export type RuleDatabaseName = 'dictionarry' | 'trash';

/** A group of qualities that rank the same, best group first. */
export interface QualityTier {
  name: string;
  qualities: string[];
  allowed: boolean;
}

export interface ProfileSummary {
  id: number;
  kind: ProfileKind;
  /** What titles point at; never changes. */
  key: string;
  name: string;
  description: string;
  /** Set for the built-in profiles, which can be put back to their database's values. */
  preset: string | null;
  database: RuleDatabaseName;
  /** The database's profile it follows for rule updates, e.g. "2160p Efficient". */
  base: string | null;
  /** Name of the "good enough" quality group. */
  cutoff: string;
  /** How many movies or shows use it. */
  titles: number;
  defaultFor: ProfileDefaultSlot[];
}

export interface ProfilesView {
  profiles: ProfileSummary[];
  defaults: Record<ProfileDefaultSlot, string>;
  /** Dictionarry's and TRaSH's own profiles, which a new profile can start from. */
  starters: { database: RuleDatabaseName; kind: ProfileKind; name: string; description: string }[];
  /** Said once after the built-in profiles moved to Dictionarry. */
  notice: { changed: { kind: ProfileKind; name: string }[]; kept: { kind: ProfileKind; name: string }[] } | null;
}

export interface ProfileRuleView {
  /** The rule's id (TRaSH's id, "dict:<name>" or "own:<id>"). */
  trashId: string;
  source: RuleDatabaseName | 'own';
  /** Its name in its database, shown small beside the label. */
  name: string;
  label: string;
  explain: string;
  /** Heading it's listed under, e.g. "Trusted groups". */
  group: string | null;
  enabled: boolean;
  score: number;
  /** The database's own points, to show when you've changed them; null for your own rules. */
  databaseScore: number | null;
  /** A rule update changed its points while you'd changed them too: their new points (you kept yours). */
  conflict: number | null;
}

/** MB per minute of runtime. */
export interface SizeLimitView {
  quality: string;
  label: string;
  min: number;
  preferred: number;
  max: number;
  /** The largest size is at the top of the scale: no limit. */
  unlimited: boolean;
  /** You changed it from TRaSH's value. */
  changed: boolean;
}

export interface ProfileDetail extends ProfileSummary {
  tiers: QualityTier[];
  upgrades: boolean;
  /** Rank a fixed copy above others of the same quality before points. Dictionarry turns this off and gives points instead. */
  preferRepacks: boolean;
  minScore: number;
  cutoffScore: number;
  minUpgradeScore: number;
  sizes: SizeLimitView[];
  rules: ProfileRuleView[];
  /** Plain words for each quality name ("WEBDL-1080p" → "1080p web download"). */
  qualityLabels: Record<string, string>;
}

/** Settings → Quality → Try a name: how a profile judges one copy name. */
export interface NameCheckView {
  name: string;
  quality: string;
  qualityLabel: string;
  /** The quality group it falls in, and whether the profile takes it. */
  tier: string | null;
  tierAllowed: boolean;
  score: number;
  minScore: number;
  rules: CopyRuleView[];
  /** Would the profile take it (ignoring whether it's the right title)? */
  taken: boolean;
  /** Why not, in plain words. */
  reasons: string[];
  /** What Marquee read from the name. */
  details: CopyView['details'] & { title: string; year: number | null; source: string | null };
}

export type OwnRuleMatch = 'words' | 'group' | 'language' | 'pattern';

/** A rule you wrote: what it looks for, and its points in each profile. */
export interface OwnRuleView {
  id: number;
  trashId: string;
  name: string;
  kind: ProfileKind | 'both';
  match: OwnRuleMatch;
  value: string;
  /** Plain words: what it looks for. */
  description: string;
  /** Profile id → points (0 or missing: not counted). */
  points: Record<number, number>;
}

export interface OwnRulesView {
  rules: OwnRuleView[];
  languages: string[];
}

/** Settings → Quality → Rule updates (Dictionarry). */
export interface RuleUpdatesView {
  current: { commit: string; fetchedAt: string; shipped: boolean };
  lastCheck: { at: number; ok: boolean; message: string } | null;
  pending: {
    from: { commit: string; fetchedAt: string };
    to: { commit: string; fetchedAt: string };
    summary: string;
    rules: { kind: ProfileKind; added: string[]; removed: string[]; changed: string[] }[];
    profiles: {
      id: number;
      kind: ProfileKind;
      name: string;
      newPoints: { label: string; from: number; to: number }[];
      added: string[];
      removed: string[];
      settings: string[];
      conflicts: { label: string; yours: string; theirs: string }[];
    }[];
  } | null;
}

// ---------------------------------------------------------------- Copies we found (search)

export interface CopyRejection {
  code: string;
  message: string;
}

export interface CopyRuleView {
  trashId: string;
  /** Its name in its database, shown small. */
  name: string;
  label: string;
  explain: string;
  points: number;
}

/** One copy Marquee found, judged against the title's profile. No download link: that stays on the server. */
export interface CopyView {
  /** Points at this copy in its search, for "Download this". Only on search results. */
  id?: string;
  /** Compared with the file you already have, when you have one. */
  vsYours?: { better: boolean; message: string } | null;
  title: string;
  sizeBytes: number | null;
  seeders: number | null;
  leechers: number | null;
  publishedAt: number | null;
  infoUrl: string | null;
  /** Every Source that had it, best priority first. */
  sources: { id: number; name: string }[];
  quality: string;
  qualityLabel: string;
  /** Quality group in the profile, or null if it isn't in one. */
  tier: string | null;
  score: number;
  rules: CopyRuleView[];
  rejections: CopyRejection[];
  accepted: boolean;
  /** Its place among the copies Marquee would take, 1 = best pick; null when turned down. */
  rank: number | null;
  /** In plain words: "top" is the profile's best quality, "lower" a quality it still takes. Null when turned down. */
  grade: 'top' | 'lower' | null;
  /** A whole-season copy that has the one episode you searched for: turned down only for being a pack. */
  coversEpisode: boolean;
  /** What the name says, for badges. */
  details: { resolution: number | null; hdr: string[]; codec: string | null; audio: string | null; atmos: boolean; service: string | null; group: string | null; editions: string[]; repack: boolean };
}

export interface SourceSearchOutcome {
  sourceId: number;
  name: string;
  status: 'searched' | 'failed' | 'skipped';
  results: number;
  ms: number;
  message: string | null;
}

/** One step of a live search (`POST …/search/live`, server-sent events named "progress"). */
export interface LiveSearchStep {
  /** The last step: every Source has answered. */
  done: boolean;
  /** Sources still being asked. */
  pending: string[];
  /** The copies so far, judged. Each step has its own searchId, so a copy can be sent at once. */
  result: CopiesResult;
}

export interface CopiesResult {
  /** Send with a copy's id to download it. Good for an hour. */
  searchId: string;
  /** The file you have now, as the profile judges it. */
  yours: { name: string; qualityLabel: string; score: number } | null;
  profile: { id: number; key: string; name: string };
  /** Best first; turned-down copies after the accepted ones. */
  copies: CopyView[];
  sources: SourceSearchOutcome[];
  ms: number;
}

// ---------------------------------------------------------------- downloads

export type DownloadState = 'sent' | 'downloading' | 'done' | 'failed' | 'removed';

export interface DownloadView {
  id: number;
  kind: 'movie' | 'tv';
  /** The title's poster and its colour, for the row's art. */
  posterPath: string | null;
  posterColor: string | null;
  movieId: number | null;
  seriesId: number | null;
  season: number | null;
  episodes: number[] | null;
  /** The copy's name. */
  title: string;
  infoHash: string;
  sourceName: string | null;
  quality: string | null;
  score: number | null;
  size: number | null;
  addedAt: number;
  state: DownloadState;
  /** qBittorrent already had it; Marquee only follows it. */
  adopted: boolean;
  progress: number;
  message: string | null;
  /** "Dune: Part Two (2024)" or "Severance · S02E03". */
  titleName: string;
  /** Where its page is, e.g. /movies/12. */
  titleLink: string | null;
  /** What's happening, in plain words. */
  status: DownloadStatus;
  /** Marquee can pause, remove or replace it (not for downloads it adopted from another app). */
  canControl: boolean;
  /** Finished and not in the library yet: "Try again" puts it there. */
  canImport: boolean;
  /** In the library and still in qBittorrent: can be removed from qBittorrent (the library file stays). */
  canRemoveShared: boolean;
  /** "Try another copy" turns this one down and sends the next best: on the way, or finished but not in the library. */
  canTryAnother: boolean;
  /** The library file was unpacked from .rar files, so it's its own file rather than a hardlink. */
  unpacked: boolean;
  /** The library files it became. */
  importedPaths: string[] | null;
  /** From qBittorrent's last check; null before the first one. */
  speed: number | null;
  uploadSpeed: number | null;
  /** Seconds left, when qBittorrent knows. */
  eta: number | null;
  /** People sharing the whole copy, and others connected. */
  seeds: number | null;
  peers: number | null;
  ratio: number | null;
  uploaded: number | null;
  finishedAt: number | null;
  /** The profile it was picked for ("4K Quality"). */
  profileName: string | null;
}

/** What qBittorrent says about one download right now (Downloads → a row's details). */
export interface DownloadDetails {
  id: number;
  /** Null when qBittorrent couldn't be asked or no longer has it; `note` says why. */
  live: {
    savePath: string;
    contentPath: string;
    category: string | null;
    tags: string[];
    /** The tracker's host name only. */
    tracker: string | null;
    size: number;
    progress: number;
    downloaded: number | null;
    uploaded: number | null;
    ratio: number;
    downloadSpeed: number;
    uploadSpeed: number;
    eta: number | null;
    seedsConnected: number;
    seedsKnown: number;
    peersConnected: number;
    peersKnown: number;
    addedAt: number | null;
    completedAt: number | null;
    activeSeconds: number | null;
    seedingSeconds: number;
    files: { name: string; size: number; progress: number | null }[];
  } | null;
  note: string | null;
}

export interface DownloadStatus {
  /** e.g. "Downloading · 4.2 MB/s · about 12 min left", "Stuck · nobody is sharing it". */
  label: string;
  /** What it means and what happens next. */
  detail: string | null;
  tone: 'good' | 'busy' | 'warn' | 'bad' | 'done' | 'quiet';
  /** When Marquee will try another copy by itself, if it will. */
  nextTryAt: number | null;
}

export interface DownloadsView {
  items: DownloadView[];
  /** qBittorrent couldn't be checked: its health label and what to do. Null when it answered. */
  problem: { label: string; fix: string | null } | null;
  checkedAt: number | null;
}

/** What happened to a download, for the History page and a title's History. */
export type HistoryEvent = 'sent' | 'in_library' | 'upgraded' | 'replaced' | 'removed' | 'import_failed' | 'allowed_again' | 'title_removed' | 'renamed' | 'set_aside' | 'put_back' | 'deleted';

export interface HistoryItem {
  id: number;
  at: number;
  event: HistoryEvent;
  /** "Sent to qBittorrent", "Upgraded"… */
  label: string;
  tone: 'good' | 'bad' | 'quiet' | 'busy';
  kind: 'movie' | 'tv';
  movieId: number | null;
  seriesId: number | null;
  /** "Dune: Part Two (2024)" or "Severance · S02E03". */
  titleName: string;
  /** Its page, or null when it's no longer in the library. */
  titleLink: string | null;
  /** The copy's name. */
  copy: string | null;
  source: string | null;
  quality: string | null;
  size: number | null;
  /** Why, or what else happened. */
  detail: string | null;
  /** Who did it, when a person did. */
  who: string | null;
}

export interface HistoryView {
  items: HistoryItem[];
  /** Pass as `before` for the next (older) page; null when there's no more. */
  next: string | null;
}

/** A copy turned down for a title: searches skip it. */
export interface NeverPickItem {
  id: number;
  at: number;
  kind: 'movie' | 'tv';
  titleName: string;
  titleLink: string | null;
  /** The copy's name. */
  copy: string;
  reason: string;
}

export interface NeverPickView {
  items: NeverPickItem[];
}

export interface DownloadActionResult {
  message: string;
  /** The new download when "Try another copy" sent one. */
  next: DownloadView | null;
}

export interface SendRequest {
  searchId: string;
  copyId: string;
  /** Send it even though Marquee wouldn't pick it, or it isn't better than your file. */
  anyway?: boolean;
}

export interface SendResult {
  download: DownloadView;
  /** One plain sentence on what happened. */
  message: string;
}

// ---------------------------------------------------------------- which profile a title gets

export type ConditionField = 'genre' | 'rating' | 'year' | 'company' | 'language' | 'keyword';
export type ConditionOp = 'any' | 'all' | 'none' | 'between';

/** One test in a rule. List fields use `values`; year uses `min`/`max` (either may be open). */
export interface ConditionView {
  field: ConditionField;
  op: ConditionOp;
  values?: string[];
  min?: number | null;
  max?: number | null;
}

export interface ProfileChoiceView {
  profile: string;
  /** All must hold. */
  conditions: ConditionView[];
}

export interface ProfileChoicesView {
  /** Checked in order, first match wins; otherwise the library's default. */
  rules: Record<ProfileKind, ProfileChoiceView[]>;
  genres: Record<ProfileKind, string[]>;
  ratings: Record<ProfileKind, string[]>;
  /** ISO 639-1 code → plain name. */
  languageNames: Record<string, string>;
  /** Values from your library, most common first, to suggest while editing. */
  suggestions: Record<ProfileKind, { companies: string[]; keywords: string[]; languages: string[] }>;
}

export interface TitleFactsView {
  genres: string[];
  certification: string | null;
  year: number | null;
  companies: string[];
  language: string | null;
  keywords: string[];
}

/** How a set of rules (saved or a draft) sorts your library, and how it treats some titles. */
export interface ChoicesCheckView {
  /** Titles each rule picks (first match), then everything else. */
  counts: { rules: number[]; rest: number };
  titles: {
    id: number;
    title: string;
    year: number | null;
    facts: TitleFactsView;
    /** For each rule, whether each condition holds. */
    rules: boolean[][];
    picked: number | null;
    profile: string;
    byHand: boolean;
  }[];
}

export interface ProfileChangeView {
  id: number;
  title: string;
  year: number | null;
  from: string;
  to: string;
  /** Rule number that picked it, or null for the library default. */
  rule: number | null;
}

// ---------------------------------------------------------------- automatic searching

export interface WantedRunView {
  at: number;
  /** missing: titles with no file · better: titles you have · new: new episodes from the Sources' newest copies */
  kind: 'missing' | 'better' | 'new';
  /** Searches made (for "new": copies looked at). */
  searched: number;
  /** `href` is the movie or show page; `title` says which season or episode for TV. */
  sent: { href: string; title: string; copy: string }[];
  problems: string[];
  /** A preview: what it would send. Nothing was sent. */
  preview?: boolean;
  /** Stopped early at the daily limit. */
  capped?: boolean;
}

/** Settings → Automatic searching: Marquee looking for Wanted movies and episodes by itself. */
export interface AutomationView {
  movies: AutomationKind;
  tv: AutomationKind;
  /** Copies Marquee may send by itself in 24 hours (0 = no limit), and how many it has sent in the last 24 hours. */
  dailyLimit: number;
  sentToday: number;
  /** Approved requests search and download a copy at once; off, they wait for an admin to pick one. */
  requestsGrab: boolean;
}

export interface AutomationKind {
  on: boolean;
  /** How many movies (or shows) are marked Wanted. */
  wanted: number;
  /** The last few searches Marquee ran by itself, newest first. */
  runs: WantedRunView[];
}

// ---- Calendar ----

export interface CalendarItem {
  /** An episode of a show, or a movie coming out. */
  kind: 'episode' | 'movie';
  /** Episodes: the show. Movies: null. */
  seriesId: number | null;
  /** Movies: the movie. Episodes: null. */
  movieId: number | null;
  /** The show's or movie's name. */
  show: string;
  posterPath: string | null;
  /** Episodes only (0 for movies). */
  season: number;
  episode: number;
  /** Episodes: the episode's name. Movies: how it comes out ("In cinemas", "Out to stream or buy", "On disc"). */
  title: string | null;
  /** "2026-11-18" */
  airDate: string;
  /** have: in your library · downloading · missing: aired, not here · coming: not aired yet · not_watched: the show isn't watched */
  state: 'have' | 'downloading' | 'missing' | 'coming' | 'not_watched';
  /** What happens next, in plain words. */
  note: string;
}

export interface CalendarView {
  from: string;
  to: string;
  today: string;
  items: CalendarItem[];
}

// ---- Built-in sites ----

/** One setting a site asks for when you add it. */
export interface SiteField {
  name: string;
  /** info: text to read, nothing to fill in. */
  type: 'text' | 'password' | 'checkbox' | 'select' | 'multiselect' | 'info';
  label: string;
  /** For info. */
  text?: string;
  /** Never sent back once saved (passwords, cookies, keys). */
  secret?: boolean;
  default?: string | string[] | boolean | null;
  options?: { value: string; label: string }[];
}

/** A site in Marquee's catalogue. */
export interface SiteSummary {
  id: string;
  name: string;
  description: string;
  /** public: anyone can use it · private: needs an account · semiPrivate: an account helps */
  type: 'public' | 'private' | 'semiPrivate';
  language: string | null;
  /** catalogue: from Prowlarr's list · custom: a file in your sites folder · builtin: written into Marquee */
  origin: 'catalogue' | 'custom' | 'builtin';
  movies: boolean;
  tv: boolean;
  /** Why Marquee can't run it yet, or null. */
  unsupported: string | null;
}

export interface SiteForm extends SiteSummary {
  /** Addresses the site answers on, first is usual. */
  links: string[];
  fields: SiteField[];
}

export interface SitesView {
  sites: SiteSummary[];
  catalogue: { refreshedAt: number | null; message: string | null; count: number; customFolder: string };
}

/** Values of a site's settings. Secrets come back as { saved: true } instead of their value. */
export type SiteSettingsView = Record<string, string | string[] | boolean | { saved: boolean } | null>;

export interface BringOverResult {
  /** Now run by Marquee itself. */
  moved: string[];
  /** Moved, but Prowlarr doesn't share passwords and cookies: type them once. */
  needSignIn: string[];
  /** Not in Marquee's catalogue, so still searched through Prowlarr. */
  notInCatalogue: string[];
  message: string;
}

export interface SolverView {
  enabled: boolean;
  /** Another solver's address (For experts); null uses the one inside Marquee. */
  url: string | null;
  /** Whether this install has a solver inside it. */
  bundled: boolean;
  /** off · starting · ready · failed · missing (no solver here and no address given) */
  state: 'off' | 'starting' | 'ready' | 'failed' | 'missing';
  message: string;
}


// ---- Discover, requests and notifications (Milestone 5) ----

/** Where a title stands for the person looking at it. */
export type CardState = 'in_library' | 'downloading' | 'pending' | 'approved' | 'declined' | 'none';

export interface DiscoverCard {
  kind: 'movie' | 'series';
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  overview: string;
  /** TMDB's 0–10 score; null when it has none yet. */
  score: number | null;
  genres: string[];
  state: CardState;
  /** The movie or show in your library, when it's there. */
  libraryId: number | null;
  /** "New", "Coming", "Trending"… */
  badge: string | null;
}

export interface DiscoverRow {
  id: string;
  title: string;
  subtitle: string | null;
  items: DiscoverCard[];
}

export interface ServiceChip {
  key: string;
  name: string;
}

export interface DiscoverPage {
  type: 'all' | 'movie' | 'series';
  /** "all" or a service key. */
  service: string;
  /** Services this person hasn't hidden. */
  services: ServiceChip[];
  hero: DiscoverCard[];
  rows: DiscoverRow[];
  /** Genres to browse, by name. */
  genres: string[];
  /** The genre being browsed, if any. */
  genre: string | null;
}

/** Everything TMDB knows about a title that a page can show. */
export interface TitleDetails {
  /** Release date (movies) or first air date (shows), "2026-12-20". */
  releaseDate: string | null;
  /** False for a movie not out yet, or a show whose first episode hasn't aired. */
  released: boolean;
  /** Movies, US: premiere, cinema, digital and disc dates. */
  releases: { kind: string; date: string }[];
  originalTitle: string | null;
  language: string | null;
  status: string | null;
  /** TMDB's 0–10 score and how many votes. */
  score: number | null;
  votes: number;
  directors: string[];
  writers: string[];
  studios: string[];
  networks: string[];
  countries: string[];
  budget: number | null;
  revenue: number | null;
  homepage: string | null;
  seasonCount: number | null;
  episodeCount: number | null;
  lastAirDate: string | null;
  nextAirDate: string | null;
  /** Movies: not out anywhere yet, only in cinemas, or out to stream or buy. Shows are always "out". */
  stage: 'announced' | 'cinemas' | 'out';
  /** Movies: when it's out to stream or buy. `known` is false when it's a guess (cinema date + 90 days). */
  homeRelease: { date: string; known: boolean } | null;
}

/** Scores from TMDB and, with an MDBList key, IMDb, Rotten Tomatoes and Metacritic. */
export interface TitleRatings {
  tmdb: { score: number; votes: number } | null;
  imdb: { score: number; votes: number } | null;
  /** Critics' Tomatometer, 0–100. */
  rottenTomatoes: number | null;
  metacritic: number | null;
  imdbId: string | null;
}

export interface CastMember {
  /** TMDB person id; opens their page. */
  id: number | null;
  name: string;
  character: string | null;
  profilePath: string | null;
}

/** A person in search: an actor, director, writer or producer. */
export interface PersonHit {
  id: number;
  name: string;
  profilePath: string | null;
  /** "Acting", "Directing", "Production"… */
  department: string | null;
  /** A few titles they're known for. */
  knownFor: string[];
}

/** A studio (makes movies and shows) or a network (airs shows) in search. */
export interface StudioHit {
  kind: 'company' | 'network';
  id: number;
  name: string;
  logoPath: string | null;
}

/** `/api/discover/find`: people, studios and networks, and genres for a search. Titles come from the title search. */
export interface FindResult {
  people: PersonHit[];
  studios: StudioHit[];
  genres: string[];
}

/** `/api/discover/browse`: what a studio, network or genre has, most popular first. */
export interface BrowsePage {
  by: 'genre' | 'company' | 'network';
  value: string;
  heading: string;
  logoPath: string | null;
  type: 'all' | 'movie' | 'series';
  cards: DiscoverCard[];
  page: number;
  more: boolean;
}

/** An actor or director on TMDB and what they've been in. */
export interface PersonDetail {
  id: number;
  name: string;
  profilePath: string | null;
  biography: string | null;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  knownFor: string | null;
  /** Movies and shows, the more popular first; `role` is their part. */
  credits: (DiscoverCard & { role: string | null })[];
}

export interface DiscoverTitle {
  details: TitleDetails;
  card: DiscoverCard;
  tagline: string | null;
  runtime: number | null;
  certification: string | null;
  genres: string[];
  /** YouTube video key; null when there's no trailer or the person turned trailers off. */
  trailerKey: string | null;
  cast: CastMember[];
  /** Services streaming it in the US, one per service. */
  providers: string[];
  /** The same, with logos. */
  watchOn: { name: string; logoPath: string | null }[];
  ratings: TitleRatings;
  /** Shows: each season with where it stands. */
  seasons: { season: number; episodeCount: number; state: CardState }[];
  similar: DiscoverRow | null;
  /** This person's own open request for it, if any. */
  request: RequestView | null;
  /** False when there's nothing left to ask for (already here, or already asked for). */
  canRequest: boolean;
  /** Plain words for why not. */
  note: string | null;
  /** Movies: the collection it's part of. */
  collection: { tmdbId: number; name: string } | null;
}

/** One season of a show that may not be in the library yet, from TMDB, so you can look before asking. */
export interface SeasonPreview {
  season: number;
  episodes: { episode: number; title: string | null; airDate: string | null; overview: string | null; aired: boolean }[];
}

/** A movie collection ("The Matrix Collection") and where each film stands. */
export interface CollectionView {
  tmdbId: number;
  name: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  /** New films in it are added as Wanted when they're announced. */
  wanted: boolean;
  parts: {
    tmdbId: number;
    title: string;
    year: number | null;
    posterPath: string | null;
    overview: string;
    /** In Marquee's library (with or without a file). */
    libraryId: number | null;
    /** Has a file. */
    have: boolean;
    wanted: boolean;
    /** Out to stream or buy. */
    released: boolean;
  }[];
}

/** Which episodes of a show Marquee wants, in one choice. */
export type ShowPreset = 'all' | 'future' | 'latest' | 'first' | 'none';

// ---------------------------------------------------------------- Settings → Lists

export type ListKind = 'plex_watchlist' | 'trakt' | 'imdb' | 'letterboxd';

export interface ListView {
  id: number;
  kind: ListKind;
  name: string;
  url: string | null;
  /** Plex watchlists: whose. */
  owner: { id: number; name: string } | null;
  enabled: boolean;
  profile: string | null;
  showPreset: ShowPreset;
  lastSyncAt: number | null;
  lastOk: boolean | null;
  lastMessage: string | null;
  /** Titles seen on it so far, and how many it added or asked for. */
  seen: number;
  added: number;
  /** Titles from the first read waiting for you to choose which to take. */
  waiting: number;
}

export interface ListItemView {
  kind: 'movie' | 'series';
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  seenAt: number;
  /** 'waiting' (for you to choose), 'skipped' (left out when you chose), 'added', 'asked', 'already'… */
  outcome: string;
  outcomeText: string;
  /** Waiting or left-out titles: where it already stands ("In your library", "Already asked for"), or null. */
  standing: string | null;
}

export interface ListChoiceResult {
  taken: number;
  leftOut: number;
  message: string;
  list: ListView;
}

export interface ListsView {
  /** Trakt, IMDb and Letterboxd lists. */
  lists: ListView[];
  /** Everyone, with their Plex watchlist when it's followed. */
  people: { userId: number; name: string; role: 'admin' | 'member' | 'kid'; plexLinked: boolean; canRead: boolean; watchlist: ListView | null }[];
  exclusions: { kind: 'movie' | 'series'; tmdbId: number; title: string; year: number | null; addedAt: number }[];
  traktKeySet: boolean;
}

/** The top 10 movies and top 10 shows on one streaming service. */
export interface ServiceTop {
  service: string;
  movies: DiscoverCard[];
  shows: DiscoverCard[];
  /** True when these are the service's own Top 10 (from Streaming Availability); false for TMDB's "popular on it", shown without numbers. */
  ranked: boolean;
  /** Admins: why the list isn't the real Top 10 and what to do, in plain words. Null when it is. */
  note: string | null;
}

export interface DiscoverPrefs {
  hiddenServices: string[];
  trailers: boolean;
  /** Every service there is a chip for (sent back with the person's choices). */
  all?: ServiceChip[];
}

export type RequestState = 'pending' | 'unreleased' | 'searching' | 'looking' | 'downloading' | 'ready' | 'declined';

export interface RequestView {
  id: number;
  kind: 'movie' | 'series';
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  /** null = the whole show (or a movie). */
  seasons: number[] | null;
  requestedBy: { id: number; name: string } | null;
  state: RequestState;
  /** A plain sentence for the state. */
  stateText: string;
  /** While it's still looking: what the title's last search found, for admins ("23 copies, none good enough for 4K Quality: 15 too big"). */
  searchNote: { at: number; text: string } | null;
  /** The profile picked on approval (its name); null = chosen by the rules. */
  profile: string | null;
  reason: string | null;
  decidedBy: string | null;
  createdAt: number;
  decidedAt: number | null;
  /** The movie or show page, once it's in the library. */
  href: string | null;
}

export interface NewRequest {
  kind: 'movie' | 'series';
  tmdbId: number;
  /** Shows: which seasons; omit for the whole show. */
  seasons?: number[];
  /** Shows, admins: which episodes, as one choice (instead of seasons). */
  preset?: ShowPreset;
}

/** One bit of information a notification carries, for {{key}} in its wording. */
export interface NotificationVar {
  key: string;
  label: string;
  /** Shown in the wording editor's preview. */
  example: string;
}

export type NotificationGroup = 'Requests' | 'Downloads' | 'Problems' | 'Watching' | 'Marquee';

/**
 * How a message arrives on a phone. Pushover gets -2, -1, 0 or 1; ntfy 1 to 4.
 * "high" is Time Sensitive on an iPhone: it breaks through Focus.
 */
export type NotificationPriority = 'silent' | 'quiet' | 'normal' | 'high';

export interface NotificationEventInfo {
  key: string;
  group: NotificationGroup;
  /** Off until you turn it on (chatty events, like every pause). */
  quiet?: boolean;
  label: string;
  description: string;
  /** Who it's for: admins (channels and inbox), or the person who asked. */
  audience: 'admins' | 'requester';
  vars: NotificationVar[];
  /** Marquee's own wording (templates). */
  title: string;
  body: string;
  image: string;
  /** How it arrives on phones unless an admin changes it. */
  priority: NotificationPriority;
}

export interface NotificationChannelView {
  id: number;
  kind: 'pushover' | 'ntfy' | 'webhook' | 'apns';
  name: string;
  enabled: boolean;
  /** Shared with every admin (admin messages only), not one person's own. */
  shared: boolean;
  /** iPhones: which signed-in phone this is. */
  deviceId?: string;
  events: string[];
  /** Non-secret part of the setup, e.g. the ntfy topic. */
  detail: string;
  lastOkAt: number | null;
  /** What went wrong last time, in plain words. */
  lastError: string | null;
}

/** Lock Screen cards Marquee starts by itself on a phone. Null: not offered to this person. */
export interface LiveSettings {
  downloads: boolean | null;
  watching: boolean | null;
}

/** What one iPhone gets: every message its person can have, and the ones switched on. */
export interface DevicePushEvents {
  events: NotificationEventInfo[];
  on: string[];
}

export interface NotificationInboxItem {
  id: number;
  event: string;
  title: string;
  body: string;
  link: string | null;
  image: string | null;
  createdAt: number;
  read: boolean;
}

/** The wording for one event: Marquee's, or the admin's own. */
export interface NotificationTemplateView {
  event: string;
  title: string;
  body: string;
  image: string;
  /** True when an admin changed it. */
  custom: boolean;
  /** How it arrives on phones: the admin's choice, or Marquee's. */
  priority: NotificationPriority;
}

export interface NotificationPreview {
  title: string;
  body: string;
  image: string | null;
  /** Names in the wording this event doesn't have. */
  unknown: string[];
}

/** Someone on Plex or Jellyfin who could get a Marquee account. */
export interface ServerPerson {
  id: string;
  username: string;
  name: string;
  /** Marquee username if they already have an account. */
  marqueeUser: string | null;
  /** An existing Marquee account with the same name, to link instead of making a new one. */
  suggest: number | null;
}

// ---- Activity (Plex and Jellyfin watching) ----

/** One line about a stream: "Video" · "4K HEVC → 720p H264". */
export interface StreamFact {
  label: string;
  value: string;
}

export interface NowPlayingView {
  server: 'plex' | 'jellyfin';
  /** The server's id for the stream; send it to stop the stream. */
  sessionId: string;
  platform: string;
  /** "4k", "1080", "720", "480" or "sd". */
  resolution: string | null;
  startedAt: number;
  user: string;
  /** The movie or show. */
  title: string;
  /** Year for a movie; "S02E03 · Episode name" for TV. */
  subtitle: string | null;
  device: string;
  state: 'playing' | 'paused' | 'buffering';
  /** 0 to 1 */
  progress: number;
  transcoding: boolean;
  /** Why it's being converted, in plain words (from Plex or Jellyfin); null when it isn't or the server doesn't say. */
  convertReason?: string | null;
  /** The title's page in Marquee, if the library has it. */
  href: string | null;
  /** TMDB artwork paths: the library's, or TMDB's for something that isn't in it. */
  posterPath: string | null;
  backdropPath: string | null;
  /** How it's being sent to the device, in plain lines. */
  facts: StreamFact[];
  /** How long it runs, when the server says. */
  durationMs: number | null;
  /** The viewer's picture, when they have a Marquee account with one. */
  userAvatar: string | null;
}

export interface PlayView {
  id: number;
  server: 'plex' | 'jellyfin';
  user: string;
  title: string;
  subtitle: string | null;
  at: number;
  href: string | null;
}

export interface ActivityStats {
  days: number;
  total: number;
  last24h: number;
  perDay: { day: string; plays: number }[];
  /** Watches by hour of the day (0 to 23), in the server's time zone. */
  hours: number[];
  /** Watches by day of the week, Sunday first. */
  weekdays: number[];
  users: { name: string; plays: number }[];
  movies: { name: string; plays: number }[];
  shows: { name: string; plays: number }[];
  servers: { plex: number; jellyfin: number };
  /** From streams Marquee saw happen (not the servers' older history). */
  live: {
    streams: number;
    watchHours: number;
    /** Most streams playing at once. */
    peakStreams: number;
    direct: number;
    converted: number;
    platforms: { name: string; plays: number }[];
    resolutions: { name: string; plays: number }[];
    watchTime: { name: string; hours: number }[];
  };
  library: { files: number; bytes: number; resolutions: { name: string; count: number }[]; codecs: { name: string; count: number }[] };
}

export interface PersonSummary {
  name: string;
  plays: number;
  hours: number;
  last: number | null;
  devices: string[];
}

export interface StreamView {
  id: number;
  server: 'plex' | 'jellyfin';
  title: string;
  subtitle: string | null;
  device: string;
  platform: string;
  resolution: string | null;
  converted: boolean;
  startedAt: number;
  watchedMs: number;
  progress: number;
  /** Still playing. */
  going: boolean;
}

export interface PersonView extends PersonSummary {
  top: { name: string; plays: number }[];
  recent: PlayView[];
  streams: StreamView[];
}

export interface WatchersView {
  watchers: { user: string; plays: number; last: number; /** Different episodes seen (TV only). */ episodes: number | null }[];
}

// ---------------- Watched sync (Plex ↔ Jellyfin) ----------------

export interface WatchSyncPerson {
  userId: number;
  name: string;
  /** linked: on both servers; not_linked: needs a link; problem: couldn't read. */
  state: 'linked' | 'not_linked' | 'problem';
  /** What to do, in plain words, when it isn't linked or failed. */
  note: string | null;
  toPlex: number;
  toJellyfin: number;
  /** A few titles that would get a tick. */
  examples?: string[];
}

export interface WatchSyncPlan {
  ready: boolean;
  problem: string | null;
  people: WatchSyncPerson[];
  /** Ticks that would be added. */
  total: number;
}

export interface WatchSyncRun {
  at: number;
  ticked: number;
  /** Resume points copied to the other server. */
  resumed?: number;
  failed: number;
  problem: string | null;
}

export interface WatchSyncStatus {
  enabled: boolean;
  /** Resume points are synced too (where someone stopped). */
  resume: boolean;
  last: WatchSyncRun | null;
  runs: { at: number; ticks: number; undone: number; items: { person: string; title: string; server: string }[] }[];
}

// ---------------- Running Marquee: Health, backups, logs ----------------

/** A background job on the Health page. */
export interface JobView {
  id: string;
  label: string;
  description: string;
  /** "Every 5 minutes", "Only when you ask". */
  every: string;
  /** ok: last run went fine (or hasn't run yet) · busy: running now · problem: last run failed · off: switched off. */
  tone: 'ok' | 'busy' | 'problem' | 'off';
  running: boolean;
  /** Why it's off, in plain words (and where to turn it on). */
  off: string | null;
  lastStartedAt: number | null;
  lastFinishedAt: number | null;
  /** null while running or before the first run. */
  lastOk: boolean | null;
  /** What the last run did, or what went wrong. */
  lastMessage: string | null;
  /** When it runs by itself next; null when off or only by hand. */
  nextAt: number | null;
}

/** One thing Marquee depends on (a Source, qBittorrent, Plex, TMDB…) and how it is. */
export interface ConnectionView {
  key: string;
  group: 'Sources' | 'Downloader' | 'Media servers' | 'Services';
  name: string;
  tone: 'ok' | 'attention' | 'problem' | 'off';
  /** Plain state, e.g. "Working", "Key turned down". */
  state: string;
  /** What to do about it, or null when nothing's needed. */
  fix: string | null;
  /** What it said, when that helps. Never holds secrets. */
  detail: string | null;
  /** The page where it's fixed. */
  to: string;
}

/** Free space on one folder Marquee writes to. */
export interface DiskView {
  key: 'downloads' | 'movies' | 'tv';
  label: string;
  path: string;
  /** Bytes; null when Marquee can't see the folder. */
  free: number | null;
  total: number | null;
  tone: 'ok' | 'problem';
  state: string;
  fix: string | null;
}

export interface DiskSettingsView {
  /** Where downloads land, as Marquee sees it. */
  downloadsFolder: string;
  /** false: worked out from the downloader's folder pairs (or /data/torrents). */
  downloadsFolderSet: boolean;
  /** Marquee keeps at least this much free on each disk. */
  minFreeGb: number;
  defaultMinFreeGb: number;
}

export interface DiskSettingsUpdate {
  /** null or "" works it out again. */
  downloadsFolder?: string | null;
  /** null puts the default back. */
  minFreeGb?: number | null;
}

export interface HealthView {
  checkedAt: number;
  /** How many rows need you. */
  problems: number;
  connections: ConnectionView[];
  disks: DiskView[];
  disk: DiskSettingsView;
  jobs: JobView[];
}

export type BackupKind = 'nightly' | 'by_hand' | 'before_restore' | 'before_update';

export interface BackupView {
  /** File name; also its id in the API. */
  name: string;
  size: number;
  createdAt: number;
  kind: BackupKind;
}

export interface BackupsView {
  /** Where backups are kept, inside Marquee's data folder. */
  folder: string;
  keepDays: number;
  /** Newest first. */
  backups: BackupView[];
  lastNightly: number | null;
  nextNightly: number | null;
}

export interface RestoreResult {
  restored: BackupView;
  /** The backup taken just before, to undo the restore. */
  safety: BackupView;
  message: string;
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogLine {
  id: number;
  at: number;
  level: LogLevel;
  /** The part of Marquee it came from ("sources", "downloads"), when it said. */
  area: string | null;
  message: string;
}

export interface LogsView {
  /** Oldest first. */
  lines: LogLine[];
  /** Lines kept in memory right now (all levels). */
  kept: number;
  /** The most Marquee keeps. */
  keepMax: number;
}

// ---------------- Library care (remove, rename, manual import, replaced files) ----------------

/** What "Remove from Marquee" would do, shown before anything happens. */
export interface RemovalPreview {
  kind: 'movie' | 'series';
  title: string;
  /** The library files Marquee knows for it, plus their subtitles: exactly what "Delete its files too" deletes. */
  files: { path: string; sizeBytes: number }[];
  totalBytes: number;
  /** The title's folder, when it has one. Removed only if it's empty afterwards. */
  folder: string | null;
  /** Downloads for it that haven't reached the library yet. */
  onTheWay: { id: number; copy: string; status: string }[];
  /** Downloads already in the library and still sharing; they carry on until their seeding rule. */
  sharing: number;
  /** People who asked for it. Their requests are taken away so it can be asked for again. */
  requests: string[];
}

export interface RemovalInput {
  /** Also delete these files. Must be exactly the preview's list, so nothing is deleted that wasn't shown. */
  deleteFiles?: string[];
  /** Don't add it back when scanning the library folders. */
  leaveOut: boolean;
  /** Downloads on the way: stop them and remove them from qBittorrent with what's downloaded so far, or only stop following them. */
  onTheWay: 'remove' | 'leave';
}

export interface RemovalResult {
  message: string;
  deleted: string[];
  /** Files that couldn't be deleted, with why. */
  problems: string[];
}

/** A title left out of scans. */
export interface LeftOutItem {
  id: number;
  kind: 'movie' | 'series';
  tmdbId: number;
  title: string;
  year: number | null;
  path: string | null;
  at: number;
  who: string | null;
}

export interface RenameMove {
  from: string;
  to: string;
  what: 'video' | 'subtitle' | 'other';
}

export interface RenameTitlePlan {
  kind: 'movie' | 'series';
  id: number;
  title: string;
  /** The title's folder now, and after. Equal when the folder keeps its name. */
  folderFrom: string | null;
  folderTo: string | null;
  moves: RenameMove[];
  /** Files left as they are, with why ("Another file already has that name."). */
  skipped: { path: string; reason: string }[];
}

/** "Rename files": every change, before anything moves. */
export interface RenamePlanView {
  kind: 'movie' | 'tv';
  /** Only titles with something to change. */
  titles: RenameTitlePlan[];
  /** Files already named the way the pattern says. */
  alreadyRight: number;
  pattern: string;
}

export interface RenameRunView {
  id: number;
  at: number;
  kind: 'movie' | 'tv';
  label: string;
  files: number;
  who: string | null;
  undoneAt: number | null;
}

export interface RenameResult {
  run: RenameRunView | null;
  moved: number;
  problems: string[];
  message: string;
}

export interface BrowseView {
  /** The folder shown, or null for the list of places you can start from. */
  path: string | null;
  parent: string | null;
  folders: { name: string; path: string }[];
  /** Where you can start: the downloads folder and the two library folders. */
  places: { label: string; path: string }[];
}

/** One video file found in a folder for "Put files in your library". */
export interface ImportFile {
  path: string;
  name: string;
  sizeBytes: number;
  /** Subtitles beside it that come along. */
  subtitles: string[];
  /** Already in your library under this title (nothing to do). */
  inLibrary: { kind: 'movie' | 'series'; id: number; title: string } | null;
  /** Marquee's guess, which you can change. */
  guess: ImportGuess | null;
}

export interface ImportGuess {
  kind: 'movie' | 'series';
  tmdbId: number;
  title: string;
  year: number | null;
  /** Shows only. */
  season: number | null;
  episodes: number[];
  /** Already in your library (its id there). */
  libraryId: number | null;
}

export interface ImportScanView {
  folder: string;
  files: ImportFile[];
  /** Under a library folder: files are moved, not linked. */
  inLibraryFolder: boolean;
}

export interface ImportItemInput {
  path: string;
  kind: 'movie' | 'series';
  tmdbId: number;
  season?: number;
  episodes?: number[];
}

export interface ImportItemResult {
  path: string;
  ok: boolean;
  message: string;
  href: string | null;
}

/** The hidden `.marquee-replaced` folders: files set aside by upgrades. */
export interface ReplacedView {
  folders: { label: string; path: string; files: number; bytes: number; freedBytes: number }[];
  files: number;
  bytes: number;
  /** What emptying them gives back. Files still shared by a download in qBittorrent free nothing. */
  freedBytes: number;
}

// ---------------------------------------------------------------- Library → Clean up

export interface CleanupFileView {
  /** Where it is, as Marquee sees it. */
  path: string;
  name: string;
  /** Its folder under the library folder. */
  folder: string;
  sizeBytes: number;
  /** Another hardlink keeps it (usually the download qBittorrent shares), so removing it frees no space yet. */
  shared: boolean;
}

/** A movie, or an episode, with more than one video file. */
export interface CopyGroup {
  key: string;
  kind: 'movie' | 'series';
  titleId: number;
  /** "Dune (2021)" or "Severance · S01E02". */
  title: string;
  href: string;
  files: (CleanupFileView & {
    addedAt: number | null;
    /** "2160p · WEB-DL · DV · x265 · FLUX". */
    quality: string | null;
    /** What the title's profile calls it. */
    judged: string;
    /** The one the title's profile likes best: Clean up suggests keeping it. */
    best: boolean;
  })[];
}

/** One thing in the recycle bin (a set-aside folder). */
export interface SetAsideItem {
  path: string;
  name: string;
  root: 'movies' | 'tv' | 'downloads';
  rootLabel: string;
  /** Where it was, and its folder there. */
  originalPath: string;
  originalFolder: string;
  sizeBytes: number;
  /** What deleting it gives back (0 when another hardlink keeps it). */
  freedBytes: number;
  setAsideAt: number;
  title: { name: string; href: string } | null;
  /** Nothing is where it was, so it can go back. */
  canPutBack: boolean;
}

export interface SetAsideView {
  items: SetAsideItem[];
  bytes: number;
  freedBytes: number;
}

export interface CleanupDownloadsView {
  /** False when Marquee can't tell what qBittorrent uses; then nothing is listed and `problem` says why and what to do. */
  ok: boolean;
  problem: string | null;
  folder: string;
  items: {
    path: string;
    name: string;
    folder: string;
    isFolder: boolean;
    files: number;
    sizeBytes: number;
    freedBytes: number;
    /** Every file in it is also in the library (hardlinked), so removing it frees nothing. */
    inLibrary: boolean;
    modifiedAt: number;
  }[];
}

export interface UntrackedFile extends CleanupFileView {
  root: 'movies' | 'tv';
  modifiedAt: number;
  /** Why it isn't any title's, in plain words. */
  reason: string;
  /** Where to sort it out (a title page, Needs a match, Left out), if anywhere. */
  href: string | null;
}

export type ReconcileGroupKey = 'missing' | 'stuck' | 'orphan' | 'done' | 'sharing' | 'downloading';

/** One torrent in qBittorrent, as Clean up → In qBittorrent sees it. */
export interface ReconcileTorrent {
  hash: string;
  name: string;
  /** What qBittorrent says, in plain words. */
  status: string;
  group: ReconcileGroupKey;
  /** "Marquee", "Radarr", "Sonarr", "Another app (category)". */
  sentBy: string;
  /** Marquee follows it on the Downloads page. */
  followed: boolean;
  /** The library title one of its files is (a hardlink), if any. */
  feeds: { name: string; href: string } | null;
  sizeBytes: number;
  /** What removing it with its files gives back (files with another hardlink free nothing). */
  freedBytes: number;
  progress: number;
  ratio: number;
  sharingDays: number;
  /** Its sharing rule, in plain words. */
  rule: string;
  /** From a private tracker (qBittorrent 5+ says); null when unknown. */
  isPrivate: boolean | null;
  addedAt: number | null;
  /** Saved inside a library folder: can only be removed without its files. */
  inLibraryFolder: boolean;
}

export interface ReconcileView {
  ok: boolean;
  problem: string | null;
  checkedAt: number;
  total: number;
  groups: { key: ReconcileGroupKey; label: string; explain: string; items: ReconcileTorrent[]; freedBytes: number }[];
}

export interface CleanupResult {
  done: number;
  problems: string[];
  message: string;
}

// ---------------------------------------------------------------- Something wrong?

export type IssueProblem = 'picture' | 'sound' | 'subtitles' | 'wrong_title' | 'other';

export interface IssueView {
  id: number;
  kind: 'movie' | 'series';
  /** The movie's or show's library id. */
  titleId: number | null;
  /** "Severance (2022)". */
  title: string;
  /** Shows: "S02E03" or "S02", or null for the whole show. */
  where: string | null;
  href: string | null;
  problem: IssueProblem;
  problemText: string;
  message: string;
  status: 'open' | 'fixed';
  by: string;
  byId: number | null;
  createdAt: number;
  updatedAt: number;
  fixedAt: number | null;
  comments: { id: number; by: string; byId: number | null; body: string; createdAt: number }[];
}

// ---------------------------------------------------------------- Watching: never watched, Tautulli

/** Titles in the library nobody has watched, or not in a year. Read-only. */
export interface UnwatchedView {
  kind: 'movie' | 'series';
  since: 'never' | 'year';
  items: { id: number; title: string; year: number | null; posterPath: string | null; addedAt: number; lastPlayed: number | null; plays: number; href: string }[];
  /** Why the list may be misleading (no plays seen yet), or null. */
  note: string | null;
}

export interface TautulliImportView {
  imports: { at: number; added: number; skipped: number; seen: number; undoneAt: number | null }[];
}


/** Settings → Notifications → iPhone app. The key itself is never sent back. */
export interface ApnsSettingsView {
  keySet: boolean;
  keyId: string;
  teamId: string;
  bundleId: string;
  /** Everything is filled in, so Marquee can send. */
  ready: boolean;
}
