import { sqliteTable, text, integer, real, uniqueIndex, primaryKey } from 'drizzle-orm/sqlite-core';

// Timestamps are stored as Unix milliseconds.

export const users = sqliteTable(
  'users',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    username: text('username').notNull().unique(),
    displayName: text('display_name').notNull(),
    email: text('email'),
    /** Null for accounts that only sign in through Plex or OIDC. */
    passwordHash: text('password_hash'),
    role: text('role', { enum: ['admin', 'member', 'kid'] }).notNull().default('member'),
    plexId: text('plex_id').unique(),
    plexUsername: text('plex_username'),
    /** Their own Plex sign-in token, kept from signing in with Plex, for their watchlist. Never sent to screens. */
    plexToken: text('plex_token'),
    /** Their requests go straight through (kids: only kid-safe titles). */
    skipApproval: integer('skip_approval', { mode: 'boolean' }).notNull().default(false),
    /** Most requests in 7 days; 0 means no limit. Admins have none. */
    weeklyLimit: integer('weekly_limit').notNull().default(0),
    /** The secret in their private calendar (iCal) link; null until they make one. */
    calendarToken: text('calendar_token'),
    jellyfinId: text('jellyfin_id'),
    jellyfinUsername: text('jellyfin_username'),
    oidcIssuer: text('oidc_issuer'),
    oidcSubject: text('oidc_subject'),
    /** Picture addresses from Plex and single sign-on; Marquee fetches and serves them itself. */
    plexAvatar: text('plex_avatar'),
    oidcAvatar: text('oidc_avatar'),
    createdAt: integer('created_at').notNull(),
    lastLoginAt: integer('last_login_at'),
  },
  (t) => [uniqueIndex('users_oidc_identity').on(t.oidcIssuer, t.oidcSubject)],
);

export const sessions = sqliteTable('sessions', {
  /** SHA-256 of the cookie token, so a leaked database can't be used to sign in. */
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: integer('created_at').notNull(),
  expiresAt: integer('expires_at').notNull(),
  lastSeenAt: integer('last_seen_at').notNull(),
  userAgent: text('user_agent'),
  /** How long this sign-in lasts when unused, in ms. Empty means the web's 30 days. */
  ttl: integer('ttl'),
});

/** A phone running the Marquee app. Signing in again on the same phone reuses its row. */
export const devices = sqliteTable('devices', {
  /** The app's identifierForVendor. */
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  kind: text('kind', { enum: ['ios'] }).notNull(),
  /** Hash of the phone's current sign-in (a row in `sessions`). */
  sessionId: text('session_id'),
  createdAt: integer('created_at').notNull(),
  lastSeenAt: integer('last_seen_at').notNull(),
  /** The messages chosen for this phone, kept while it has no push channel (JSON; null = never chosen). */
  pushEvents: text('push_events'),
  /** Lock Screen cards that start by themselves on this phone. */
  liveDownloads: integer('live_downloads', { mode: 'boolean' }).notNull().default(true),
  liveWatching: integer('live_watching', { mode: 'boolean' }).notNull().default(false),
});

/** Short-lived state for multi-step sign-ins (OIDC redirects, Plex PINs). */
export const loginFlows = sqliteTable('login_flows', {
  id: text('id').primaryKey(),
  kind: text('kind', { enum: ['oidc', 'plex', 'app'] }).notNull(),
  data: text('data').notNull(),
  expiresAt: integer('expires_at').notNull(),
});

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const movies = sqliteTable('movies', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tmdbId: integer('tmdb_id').notNull().unique(),
  imdbId: text('imdb_id'),
  title: text('title').notNull(),
  sortTitle: text('sort_title').notNull(),
  year: integer('year'),
  overview: text('overview'),
  posterPath: text('poster_path'),
  /** The poster's main colour, `#rrggbb`. Null until picked, or when the image couldn't be read. */
  posterColor: text('poster_color'),
  /** The poster path the colour was picked from; differs from posterPath when the poster changed. */
  posterColorFor: text('poster_color_for'),
  backdropPath: text('backdrop_path'),
  runtime: integer('runtime'),
  certification: text('certification'),
  /** JSON array of genre names */
  genres: text('genres').notNull().default('[]'),
  /** ISO 639-1, from TMDB. */
  originalLanguage: text('original_language'),
  /** JSON string[]: studios (movies) or networks and studios (TV), from TMDB. */
  companies: text('companies').notNull().default('[]'),
  /** JSON string[]: TMDB keywords. */
  keywords: text('keywords').notNull().default('[]'),
  releaseDate: text('release_date'),
  /** First US dates in cinemas, out to stream or buy, and on disc (TMDB). Null when unknown. */
  cinemaRelease: text('cinema_release'),
  digitalRelease: text('digital_release'),
  physicalRelease: text('physical_release'),
  /** Folder on disk; null for a wanted movie with nothing downloaded yet. */
  path: text('path').unique(),
  monitored: integer('monitored', { mode: 'boolean' }).notNull().default(true),
  profile: text('profile').notNull().default('cinema'),
  /** You picked the profile yourself, so the profile rules leave it alone. */
  profileByHand: integer('profile_by_hand', { mode: 'boolean' }).notNull().default(false),
  addedAt: integer('added_at').notNull(),
  refreshedAt: integer('refreshed_at').notNull(),
  /** When Marquee last searched for it by itself. */
  lastSearchedAt: integer('last_searched_at'),
  /** What the last search found, as JSON (`SearchNote` in downloads/search.ts). */
  searchNote: text('search_note'),
  /** The Plex labels Marquee added to this title (JSON list), so it never adds them twice. */
  plexLabels: text('plex_labels'),
  /** Its id on Plex and Jellyfin, as JSON ({"plex":"123"}), found once and checked before use. */
  serverRefs: text('server_refs'),
  /** TMDB's collection it belongs to ("The Matrix Collection"), if any. */
  collectionTmdbId: integer('collection_tmdb_id'),
});

export const series = sqliteTable('series', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tmdbId: integer('tmdb_id').notNull().unique(),
  tvdbId: integer('tvdb_id'),
  imdbId: text('imdb_id'),
  title: text('title').notNull(),
  sortTitle: text('sort_title').notNull(),
  year: integer('year'),
  overview: text('overview'),
  posterPath: text('poster_path'),
  /** The poster's main colour, `#rrggbb`. Null until picked, or when the image couldn't be read. */
  /** What the last search found, as JSON (`SearchNote` in downloads/search.ts). */
  searchNote: text('search_note'),
  /** The Plex labels Marquee added to this show (JSON list), so it never adds them twice. */
  plexLabels: text('plex_labels'),
  /** Its id on Plex and Jellyfin, as JSON ({"plex":"123"}), found once and checked before use. */
  serverRefs: text('server_refs'),
  posterColor: text('poster_color'),
  /** The poster path the colour was picked from; differs from posterPath when the poster changed. */
  posterColorFor: text('poster_color_for'),
  backdropPath: text('backdrop_path'),
  status: text('status'),
  network: text('network'),
  certification: text('certification'),
  genres: text('genres').notNull().default('[]'),
  /** ISO 639-1, from TMDB. */
  originalLanguage: text('original_language'),
  /** JSON string[]: studios (movies) or networks and studios (TV), from TMDB. */
  companies: text('companies').notNull().default('[]'),
  /** JSON string[]: TMDB keywords. */
  keywords: text('keywords').notNull().default('[]'),
  path: text('path').unique(),
  monitored: integer('monitored', { mode: 'boolean' }).notNull().default(true),
  profile: text('profile').notNull().default('cinema'),
  /** You picked the profile yourself, so the profile rules leave it alone. */
  profileByHand: integer('profile_by_hand', { mode: 'boolean' }).notNull().default(false),
  addedAt: integer('added_at').notNull(),
  refreshedAt: integer('refreshed_at').notNull(),
  /** Seasons and episodes that appear later are wanted too (set by the show's "which episodes" choice). */
  wantNew: integer('want_new', { mode: 'boolean' }).notNull().default(true),
});

export const episodes = sqliteTable('episodes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  seriesId: integer('series_id').notNull().references(() => series.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  episode: integer('episode').notNull(),
  title: text('title'),
  airDate: text('air_date'),
  overview: text('overview'),
  /** When Marquee last searched for it (or its season) by itself. */
  lastSearchedAt: integer('last_searched_at'),
  /** Wanted. Only counts while the show itself is wanted. */
  monitored: integer('monitored', { mode: 'boolean' }).notNull().default(true),
}, (t) => [uniqueIndex('episodes_series_season_episode').on(t.seriesId, t.season, t.episode)]);

export const mediaFiles = sqliteTable('media_files', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  path: text('path').notNull().unique(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  seriesId: integer('series_id').references(() => series.id, { onDelete: 'cascade' }),
  season: integer('season'),
  /** JSON array of episode numbers in this file (multi-episode files have several) */
  episodes: text('episodes'),
  size: integer('size').notNull(),
  mtime: integer('mtime').notNull(),
  resolution: text('resolution'),
  source: text('source'),
  hdr: text('hdr'),
  codec: text('codec'),
  releaseGroup: text('release_group'),
  addedAt: integer('added_at').notNull(),
  seenAt: integer('seen_at').notNull(),
});

/** Files that disappeared from the library folders: kept until they come back, or an admin looks for a new copy or lets them go. */
export const missingFiles = sqliteTable('missing_files', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  path: text('path').notNull().unique(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  seriesId: integer('series_id').references(() => series.id, { onDelete: 'cascade' }),
  season: integer('season'),
  /** JSON array of episode numbers the file had */
  episodes: text('episodes'),
  size: integer('size').notNull(),
  resolution: text('resolution'),
  missingSince: integer('missing_since').notNull(),
});
export type MissingFile = typeof missingFiles.$inferSelect;

/** Folders the scanner couldn't match on its own. */
export const scanItems = sqliteTable('scan_items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind', { enum: ['movie', 'series'] }).notNull(),
  path: text('path').notNull().unique(),
  parsedTitle: text('parsed_title'),
  parsedYear: integer('parsed_year'),
  status: text('status', { enum: ['unmatched', 'ignored'] }).notNull().default('unmatched'),
  /** JSON array of { tmdbId, title, year, posterPath } */
  candidates: text('candidates').notNull().default('[]'),
  reason: text('reason'),
  seenAt: integer('seen_at').notNull(),
});

export const tmdbCache = sqliteTable('tmdb_cache', {
  key: text('key').primaryKey(),
  body: text('body').notNull(),
  fetchedAt: integer('fetched_at').notNull(),
});

/**
 * Places Marquee searches for copies (older apps call these indexers). Each is
 * a Torznab feed; ones linked from Prowlarr carry its site ID.
 */
export const sources = sqliteTable('sources', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  url: text('url').notNull(),
  apiKey: text('api_key').notNull().default(''),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  /** 1–50, lower is asked first and wins ties. */
  priority: integer('priority').notNull().default(25),
  private: integer('private', { mode: 'boolean' }).notNull().default(false),
  forMovies: integer('for_movies', { mode: 'boolean' }).notNull().default(true),
  forTv: integer('for_tv', { mode: 'boolean' }).notNull().default(true),
  minSeeders: integer('min_seeders').notNull().default(1),
  /** Most searches in 24 hours; 0 means no limit. */
  dailyLimit: integer('daily_limit').notNull().default(0),
  minGapMs: integer('min_gap_ms').notNull().default(2000),
  timeoutSeconds: integer('timeout_seconds').notNull().default(30),
  /** Keep sharing until this ratio; null uses the default, 0 means no ratio limit. */
  seedRatio: real('seed_ratio'),
  /** Keep sharing for this many days; null uses the default, 0 means no time limit. */
  seedDays: real('seed_days'),
  /** JSON TorznabCaps from the last successful check. */
  caps: text('caps'),
  prowlarrId: integer('prowlarr_id').unique(),
  state: text('state', { enum: ['unchecked', 'working', 'unreachable', 'key_refused', 'sign_in_failed', 'slowed_down', 'set_aside', 'blocked', 'not_a_feed', 'not_supported', 'error'] })
    .notNull()
    .default('unchecked'),
  stateMessage: text('state_message'),
  failures: integer('failures').notNull().default(0),
  /** While failing: skipped until this time, then tried again. */
  retryAt: integer('retry_at'),
  checkedAt: integer('checked_at'),
  createdAt: integer('created_at').notNull(),
  /** feed: a Torznab address · site: Marquee searches the site itself from its definition. */
  kind: text('kind', { enum: ['feed', 'site'] }).notNull().default('feed'),
  /** For sites: the definition id ("1337x", "iptorrents"). `url` is the address picked from its links. */
  siteId: text('site_id'),
  /** JSON: the site's settings (username, password, cookie…). Secrets never leave the server. */
  siteSettings: text('site_settings').notNull().default('{}'),
  /** JSON SiteSession: cookies and browser name, kept between searches. */
  siteSession: text('site_session'),
  /** JSON { url, apiKey }: the Prowlarr feed it was before "Bring over", for "Put back". */
  wasFeed: text('was_feed'),
});

/** Site definition files: Prowlarr's catalogue, or your own from the sites folder. */
export const siteDefinitions = sqliteTable('site_definitions', {
  id: text('id').primaryKey(),
  origin: text('origin', { enum: ['catalogue', 'custom'] }).notNull(),
  yaml: text('yaml').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const sourceCalls = sqliteTable('source_calls', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sourceId: integer('source_id')
    .notNull()
    .references(() => sources.id, { onDelete: 'cascade' }),
  at: integer('at').notNull(),
  kind: text('kind', { enum: ['test', 'search'] }).notNull(),
  ok: integer('ok', { mode: 'boolean' }).notNull(),
  ms: integer('ms').notNull(),
  results: integer('results').notNull().default(0),
  message: text('message'),
});

/**
 * Quality profiles: which copies a title accepts and how they're ranked. One
 * set for movies and one for TV, since TRaSH's rules and qualities differ
 * between the two. Titles point at a profile by `key` (movies.profile, series.profile).
 */
export const profiles = sqliteTable(
  'profiles',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    kind: text('kind', { enum: ['movie', 'tv'] }).notNull(),
    /** Stable name titles refer to ("cinema"); never changes, even on rename. */
    key: text('key').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    /** The preset it can be reset to, or null for one you made. */
    preset: text('preset'),
    /** JSON Tier[]: groups of qualities, best first. */
    tiers: text('tiers').notNull(),
    /** Name of the tier that's "good enough": no upgrades past it. */
    cutoff: text('cutoff').notNull(),
    upgrades: integer('upgrades', { mode: 'boolean' }).notNull().default(true),
    minScore: integer('min_score').notNull().default(0),
    cutoffScore: integer('cutoff_score').notNull().default(10000),
    minUpgradeScore: integer('min_upgrade_score').notNull().default(1),
    /** JSON Record<quality, { min, preferred, max }> in MB per minute; overrides TRaSH's sizes. */
    sizes: text('sizes').notNull().default('{}'),
    /** Where its rules come from: 'dictionarry' (the default) or 'trash'. */
    database: text('database', { enum: ['dictionarry', 'trash'] }).notNull().default('trash'),
    /** The database's profile it follows for rule updates, e.g. "2160p Efficient"; null for none. */
    base: text('base'),
    /** Rank a fixed copy (proper/repack) above others of the same quality, before points. Dictionarry gives points instead. */
    preferRepacks: integer('prefer_repacks', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [uniqueIndex('profiles_kind_key').on(t.kind, t.key)],
);

/**
 * Which profile a new title gets: checked in order, first match wins, else
 * the library's default. A rule matches when the title has any of its genres
 * (or it lists none) and any of its age ratings (or it lists none).
 */
export const profileChoices = sqliteTable('profile_choices', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind', { enum: ['movie', 'tv'] }).notNull(),
  position: integer('position').notNull(),
  profile: text('profile').notNull(),
  /** JSON string[]: TMDB genre names. */
  genres: text('genres').notNull().default('[]'),
  /** JSON string[]: US age ratings. */
  ratings: text('ratings').notNull().default('[]'),
  /** JSON Condition[]: all must match. Replaces genres/ratings, which older rules used. */
  conditions: text('conditions').notNull().default('[]'),
});

/** The TRaSH rules a profile scores, and how many points each is worth. */
export const profileRules = sqliteTable(
  'profile_rules',
  {
    profileId: integer('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    trashId: text('trash_id').notNull(),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    score: integer('score').notNull(),
    /** A rule update changed this rule's points while you'd changed them too: their new points. You kept yours. */
    upstreamScore: integer('upstream_score'),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.trashId] })],
);

/** A rule database (Dictionarry) as applied, and a newer version waiting for you to apply it. */
export const ruleDatabaseVersions = sqliteTable(
  'rule_database_versions',
  {
    name: text('name').notNull(),
    app: text('app', { enum: ['radarr', 'sonarr'] }).notNull(),
    state: text('state', { enum: ['applied', 'pending'] }).notNull(),
    commitSha: text('commit_sha').notNull(),
    fetchedAt: text('fetched_at').notNull(),
    /** JSON DictionarryData. */
    data: text('data').notNull(),
    savedAt: integer('saved_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.name, t.app, t.state] })],
);

/** Rules you write yourself: words, groups, a language or a pattern in a copy's name. Points are set per profile. */
export const ownRules = sqliteTable('own_rules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  kind: text('kind', { enum: ['movie', 'tv', 'both'] }).notNull(),
  match: text('match', { enum: ['words', 'group', 'language', 'pattern'] }).notNull(),
  value: text('value').notNull(),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

/**
 * Comparison mode: each copy Radarr downloaded, and what Marquee would have
 * picked for the same movie. Read-only towards Radarr.
 */
export const comparisons = sqliteTable('comparisons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  radarrHistoryId: integer('radarr_history_id').notNull().unique(),
  radarrMovieId: integer('radarr_movie_id').notNull(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'set null' }),
  tmdbId: integer('tmdb_id'),
  title: text('title').notNull(),
  grabbedAt: integer('grabbed_at').notNull(),
  status: text('status', { enum: ['waiting', 'done', 'failed'] }).notNull().default('waiting'),
  /** own_search: Marquee searched its own Sources; same_list: judged Radarr's own list of copies. */
  mode: text('mode', { enum: ['own_search', 'same_list'] }),
  profile: text('profile'),
  verdict: text('verdict', { enum: ['same', 'same_quality', 'higher', 'lower', 'nothing'] }),
  /** JSON ComparedCopy: Radarr's download, as Marquee judges it. */
  radarr: text('radarr').notNull(),
  /** JSON ComparedCopy | null: Marquee's pick. */
  marquee: text('marquee'),
  /** Why it failed, or a note. */
  message: text('message'),
  checkedAt: integer('checked_at'),
});

/**
 * Downloads Marquee sent to qBittorrent, or found already there (adopted).
 * `state` is one of DOWNLOAD_STATES; the Downloads page (M3 PR 3) moves it on.
 */
export const downloads = sqliteTable('downloads', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind', { enum: ['movie', 'tv'] }).notNull(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'set null' }),
  seriesId: integer('series_id').references(() => series.id, { onDelete: 'set null' }),
  season: integer('season'),
  /** JSON array of episode numbers; null for a whole season or a movie. */
  episodes: text('episodes'),
  /** The copy's name. */
  title: text('title').notNull(),
  /** Lowercase hex. */
  infoHash: text('info_hash').notNull(),
  sourceId: integer('source_id').references(() => sources.id, { onDelete: 'set null' }),
  sourceName: text('source_name'),
  profile: text('profile'),
  quality: text('quality'),
  score: integer('score'),
  size: integer('size'),
  requestedBy: integer('requested_by').references(() => users.id, { onDelete: 'set null' }),
  addedAt: integer('added_at').notNull(),
  state: text('state', { enum: ['sent', 'downloading', 'done', 'failed', 'removed'] }).notNull().default('sent'),
  /** 1 when qBittorrent already had it and Marquee only started following it. */
  adopted: integer('adopted', { mode: 'boolean' }).notNull().default(false),
  progress: real('progress').notNull().default(0),
  lastProgressAt: integer('last_progress_at'),
  message: text('message'),
  /** qBittorrent's own state word, from the last check. Never shown as-is. */
  qbitState: text('qbit_state'),
  /** Bytes a second, seconds left and people sharing, from the last check. */
  speed: integer('speed'),
  eta: integer('eta'),
  seeds: integer('seeds'),
  /** Bytes a second going out, people connected who don't have it all yet, and bytes shared so far. */
  uploadSpeed: integer('upload_speed'),
  peers: integer('peers'),
  uploaded: integer('uploaded'),
  /** The file list has been checked for programs and fakes. */
  filesChecked: integer('files_checked', { mode: 'boolean' }).notNull().default(false),
  checkedAt: integer('checked_at'),
  finishedAt: integer('finished_at'),
  /** qBittorrent's save folder for it, as qBittorrent sees it. */
  savePath: text('save_path'),
  importedAt: integer('imported_at'),
  /** JSON string[]: the library files it became. */
  importedPaths: text('imported_paths'),
  /** Why putting it in the library failed last time, in plain words. */
  importError: text('import_error'),
  importTriedAt: integer('import_tried_at'),
  /** The library file is a copy, not a hardlink (different disks), so it takes twice the space. */
  importCopied: integer('import_copied', { mode: 'boolean' }).notNull().default(false),
  /** Uploaded ÷ downloaded, and time spent sharing, from the last check. */
  ratio: real('ratio'),
  seedingSeconds: integer('seeding_seconds'),
  /** When it met its seeding rule. */
  sharedEnoughAt: integer('shared_enough_at'),
  /** Plex or Jellyfin still has to be told about the new files. */
  scanPending: integer('scan_pending', { mode: 'boolean' }).notNull().default(false),
  /** Which media servers were told, or why one couldn't be. */
  scanMessage: text('scan_message'),
  scanTriedAt: integer('scan_tried_at'),
  /**
   * For a copy that came packed in .rar files: unpacking now, unpacked and
   * ready to go in the library, failed (tried again by itself), or broken
   * (damaged or missing parts: waits for you).
   */
  unpackState: text('unpack_state', { enum: ['unpacking', 'unpacked', 'failed', 'broken'] }),
  unpackStartedAt: integer('unpack_started_at'),
  /** The library file was unpacked from .rar files, so it's its own file rather than a hardlink. */
  importUnpacked: integer('import_unpacked', { mode: 'boolean' }).notNull().default(false),
});

export type Download = typeof downloads.$inferSelect;

/** Copies never to pick again for a title ("Never pick"), with the reason. */
/** Everything that happened to Marquee's downloads, for the History page. Only ever added to. */
export const history = sqliteTable('history', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  at: integer('at').notNull(),
  event: text('event', { enum: ['sent', 'in_library', 'upgraded', 'replaced', 'removed', 'import_failed', 'allowed_again', 'title_removed', 'renamed', 'set_aside', 'put_back', 'deleted'] }).notNull(),
  kind: text('kind', { enum: ['movie', 'tv'] }).notNull(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'set null' }),
  seriesId: integer('series_id').references(() => series.id, { onDelete: 'set null' }),
  season: integer('season'),
  /** JSON array of episode numbers; null for a whole season or a movie. */
  episodes: text('episodes'),
  downloadId: integer('download_id').references(() => downloads.id, { onDelete: 'set null' }),
  /** The copy's name. */
  copy: text('copy'),
  /** The title's name when it happened, kept for titles no longer in the library. */
  title: text('title').notNull(),
  source: text('source'),
  quality: text('quality'),
  size: integer('size'),
  /** Why, or what else happened, in plain words. */
  detail: text('detail'),
  /** Who did it, when a person did. */
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
});
export type HistoryRow = typeof history.$inferSelect;

/** Titles removed from Marquee with "don't add it back when scanning": the scan skips their folders. */
export const leftOut = sqliteTable(
  'left_out',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    kind: text('kind', { enum: ['movie', 'series'] }).notNull(),
    tmdbId: integer('tmdb_id').notNull(),
    title: text('title').notNull(),
    year: integer('year'),
    /** The folder it was in, so the scan can skip it without asking TMDB. */
    path: text('path'),
    at: integer('at').notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [uniqueIndex('left_out_title').on(t.kind, t.tmdbId)],
);
export type LeftOut = typeof leftOut.$inferSelect;

/** One run of "Rename files": every move it made, so it can be undone. */
export const renames = sqliteTable('renames', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  at: integer('at').notNull(),
  kind: text('kind', { enum: ['movie', 'tv'] }).notNull(),
  /** "Dune: Part Two (2024)", "All movies". */
  label: text('label').notNull(),
  /** JSON { from, to }[] in the order they were made. */
  moves: text('moves').notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  undoneAt: integer('undone_at'),
});

export const neverPick = sqliteTable('never_pick', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind', { enum: ['movie', 'tv'] }).notNull(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  seriesId: integer('series_id').references(() => series.id, { onDelete: 'cascade' }),
  infoHash: text('info_hash'),
  /** The copy's name. */
  title: text('title').notNull(),
  reason: text('reason').notNull(),
  at: integer('at').notNull(),
});
export type User = typeof users.$inferSelect;
export type Movie = typeof movies.$inferSelect;
export type Series = typeof series.$inferSelect;
export type Episode = typeof episodes.$inferSelect;
export type MediaFile = typeof mediaFiles.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Source = typeof sources.$inferSelect;
export type Profile = typeof profiles.$inferSelect;

export const requests = sqliteTable('requests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind', { enum: ['movie', 'series'] }).notNull(),
  tmdbId: integer('tmdb_id').notNull(),
  title: text('title').notNull(),
  year: integer('year'),
  posterPath: text('poster_path'),
  /** JSON number[]; null means the whole show (or a movie). */
  seasons: text('seasons'),
  requestedBy: integer('requested_by').references(() => users.id, { onDelete: 'set null' }),
  status: text('status', { enum: ['pending', 'approved', 'declined'] }).notNull().default('pending'),
  /** The profile the admin picked when approving; null = the rules decide. */
  profile: text('profile'),
  reason: text('reason'),
  decidedBy: integer('decided_by').references(() => users.id, { onDelete: 'set null' }),
  decidedAt: integer('decided_at'),
  createdAt: integer('created_at').notNull(),
  /** The movie or show in the library, once approved. */
  titleId: integer('title_id'),
  /** When it first reached the library (the requester is told once). */
  readyAt: integer('ready_at'),
});
export type RequestRow = typeof requests.$inferSelect;

export const userPrefs = sqliteTable('user_prefs', {
  userId: integer('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  /** JSON string[] of service keys. */
  hiddenServices: text('hidden_services').notNull().default('[]'),
  trailers: integer('trailers', { mode: 'boolean' }).notNull().default(true),
  /** JSON string[] of notification event keys this person turned off. */
  mutedEvents: text('muted_events').notNull().default('[]'),
});

export const notificationChannels = sqliteTable('notification_channels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind', { enum: ['pushover', 'ntfy', 'webhook', 'apns'] }).notNull(),
  name: text('name').notNull(),
  /** Whose channel this is. Null = a shared admin channel (Settings → Notifications). */
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  /** JSON; holds secrets, never sent back. */
  config: text('config').notNull().default('{}'),
  /** JSON string[] of event keys sent to admins on this channel. */
  events: text('events').notNull().default('[]'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at').notNull(),
  lastOkAt: integer('last_ok_at'),
  lastError: text('last_error'),
});
export type NotificationChannel = typeof notificationChannels.$inferSelect;

/** A Live Activity on someone's Lock Screen following one download, and where we last left it. */
export const liveActivities = sqliteTable(
  'live_activities',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    downloadId: integer('download_id').notNull().references(() => downloads.id, { onDelete: 'cascade' }),
    deviceId: text('device_id').notNull().references(() => devices.id, { onDelete: 'cascade' }),
    /** Apple's push token for this one activity. A secret: never sent back. */
    token: text('token').notNull(),
    environment: text('environment', { enum: ['production', 'sandbox'] }).notNull().default('production'),
    lastPercent: integer('last_percent').notNull().default(0),
    lastState: text('last_state').notNull().default(''),
    startedAt: integer('started_at').notNull(),
  },
  (t) => [uniqueIndex('live_activities_one').on(t.downloadId, t.deviceId)],
);

export const notifications = sqliteTable('notifications', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  event: text('event').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  link: text('link'),
  /** A picture address (usually cover art), when the message has one. */
  image: text('image'),
  createdAt: integer('created_at').notNull(),
  readAt: integer('read_at'),
});

/** An admin's own wording for one event. No row = Marquee's wording. */
export const notificationTemplates = sqliteTable('notification_templates', {
  event: text('event').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  image: text('image').notNull().default(''),
  updatedAt: integer('updated_at').notNull(),
});

/** How each message arrives on phones, when an admin picked something other than Marquee's choice. */
export const notificationPriorities = sqliteTable('notification_priorities', {
  event: text('event').primaryKey(),
  priority: text('priority', { enum: ['silent', 'quiet', 'normal', 'high'] }).notNull(),
  updatedAt: integer('updated_at').notNull(),
});

/** One finished watch, copied from Plex or Jellyfin. */
export const plays = sqliteTable(
  'plays',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    server: text('server', { enum: ['plex', 'jellyfin'] }).notNull(),
    serverUserId: text('server_user_id').notNull(),
    userName: text('user_name').notNull(),
    itemKey: text('item_key').notNull(),
    kind: text('kind', { enum: ['movie', 'episode'] }).notNull(),
    title: text('title').notNull(),
    show: text('show'),
    season: integer('season'),
    episode: integer('episode'),
    year: integer('year'),
    tmdbId: integer('tmdb_id'),
    playedAt: integer('played_at').notNull(),
    /** Set on plays brought in from Tautulli: which import, so it can be undone. */
    importBatch: integer('import_batch'),
  },
  (t) => [uniqueIndex('plays_once').on(t.server, t.serverUserId, t.itemKey, t.playedAt)],
);

/** One stream Marquee saw start and stop, with the time it was really playing. */
export const streams = sqliteTable('streams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  server: text('server', { enum: ['plex', 'jellyfin'] }).notNull(),
  sessionId: text('session_id').notNull(),
  userName: text('user_name').notNull(),
  kind: text('kind', { enum: ['movie', 'episode'] }).notNull(),
  title: text('title').notNull(),
  show: text('show'),
  season: integer('season'),
  episode: integer('episode'),
  year: integer('year'),
  tmdbId: integer('tmdb_id'),
  device: text('device').notNull(),
  platform: text('platform').notNull(),
  resolution: text('resolution'),
  transcoding: integer('transcoding', { mode: 'boolean' }).notNull().default(false),
  startedAt: integer('started_at').notNull(),
  lastSeenAt: integer('last_seen_at').notNull(),
  /** Null while it is still going. */
  endedAt: integer('ended_at'),
  watchedMs: integer('watched_ms').notNull().default(0),
  progress: real('progress').notNull().default(0),
});

/** One "watched" tick Marquee copied from one server to the other. */
export const watchSyncLog = sqliteTable('watch_sync_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  runAt: integer('run_at').notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  person: text('person').notNull(),
  /** The server Marquee ticked it on. */
  server: text('server', { enum: ['plex', 'jellyfin'] }).notNull(),
  serverUserId: text('server_user_id').notNull(),
  itemRef: text('item_ref').notNull(),
  title: text('title').notNull(),
  undoneAt: integer('undone_at'),
});

/** TMDB movie collections ("The Matrix Collection"). Wanted ones get new films added by themselves. */
export const collections = sqliteTable('collections', {
  tmdbId: integer('tmdb_id').primaryKey(),
  name: text('name').notNull(),
  overview: text('overview').notNull().default(''),
  posterPath: text('poster_path'),
  backdropPath: text('backdrop_path'),
  /** JSON CollectionPart[] from TMDB, oldest first. */
  parts: text('parts').notNull().default('[]'),
  /** Add films in it as they're announced, as Wanted. */
  wanted: integer('wanted', { mode: 'boolean' }).notNull().default(false),
  refreshedAt: integer('refreshed_at').notNull(),
});

/**
 * Lists Marquee follows: each person's Plex watchlist (their additions become
 * their requests) and Trakt, IMDb and Letterboxd lists (added as Wanted).
 */
export const importLists = sqliteTable('import_lists', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind', { enum: ['plex_watchlist', 'trakt', 'imdb', 'letterboxd'] }).notNull(),
  name: text('name').notNull(),
  url: text('url'),
  /** Plex watchlists: whose. */
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  /** A profile key for what it adds; null lets the profile rules choose. */
  profile: text('profile'),
  /** Shows it adds: which episodes (see library/showPresets.ts). */
  showPreset: text('show_preset').notNull().default('all'),
  lastSyncAt: integer('last_sync_at'),
  lastOk: integer('last_ok', { mode: 'boolean' }),
  lastMessage: text('last_message'),
  createdAt: integer('created_at').notNull(),
  /** When the first read finished. Until then, what's on the list waits for you to choose; after it, new titles go through by themselves. */
  startedAt: integer('started_at'),
});

/** Everything seen on a list, and what Marquee did with it (added, asked, already here, left out…). */
export const listItems = sqliteTable(
  'list_items',
  {
    listId: integer('list_id')
      .notNull()
      .references(() => importLists.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['movie', 'series'] }).notNull(),
    tmdbId: integer('tmdb_id').notNull(),
    title: text('title').notNull(),
    year: integer('year'),
    seenAt: integer('seen_at').notNull(),
    outcome: text('outcome').notNull(),
    posterPath: text('poster_path'),
  },
  (t) => [primaryKey({ columns: [t.listId, t.kind, t.tmdbId] })],
);

/** Titles lists never add. */
export const listExclusions = sqliteTable(
  'list_exclusions',
  {
    kind: text('kind', { enum: ['movie', 'series'] }).notNull(),
    tmdbId: integer('tmdb_id').notNull(),
    title: text('title').notNull(),
    year: integer('year'),
    addedAt: integer('added_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.tmdbId] })],
);

/** Letterboxd film pages Marquee has read: their TMDB id, so each is fetched once. */
export const letterboxdFilms = sqliteTable('letterboxd_films', {
  slug: text('slug').primaryKey(),
  tmdbId: integer('tmdb_id'),
  kind: text('kind'),
  seenAt: integer('seen_at').notNull(),
});

/** "Something wrong?" reports on a title (or one episode), with replies both ways. */
export const issues = sqliteTable('issues', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind', { enum: ['movie', 'series'] }).notNull(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  seriesId: integer('series_id').references(() => series.id, { onDelete: 'cascade' }),
  season: integer('season'),
  episode: integer('episode'),
  title: text('title').notNull(),
  problem: text('problem', { enum: ['picture', 'sound', 'subtitles', 'wrong_title', 'other'] }).notNull(),
  message: text('message').notNull().default(''),
  status: text('status', { enum: ['open', 'fixed'] }).notNull().default('open'),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  fixedAt: integer('fixed_at'),
  fixedBy: integer('fixed_by').references(() => users.id, { onDelete: 'set null' }),
});

export const issueComments = sqliteTable('issue_comments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  issueId: integer('issue_id')
    .notNull()
    .references(() => issues.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  body: text('body').notNull(),
  createdAt: integer('created_at').notNull(),
});

/** Where to send "start a Lock Screen card" for each kind, as the phone told us. */
export const liveStartTokens = sqliteTable(
  'live_start_tokens',
  {
    deviceId: text('device_id').notNull().references(() => devices.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['download', 'watching'] }).notNull(),
    token: text('token').notNull(),
    environment: text('environment', { enum: ['production', 'sandbox'] }).notNull().default('production'),
  },
  (t) => [primaryKey({ columns: [t.deviceId, t.kind] })],
);

/** Cards Marquee already started, so one swiped away stays away. */
export const liveStarts = sqliteTable(
  'live_starts',
  {
    deviceId: text('device_id').notNull().references(() => devices.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['download', 'watching'] }).notNull(),
    ref: text('ref').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.deviceId, t.kind, t.ref] })],
);

/** Lock Screen cards following someone's stream. */
export const liveStreams = sqliteTable(
  'live_streams',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    streamRef: text('stream_ref').notNull(),
    deviceId: text('device_id').notNull().references(() => devices.id, { onDelete: 'cascade' }),
    token: text('token').notNull(),
    environment: text('environment', { enum: ['production', 'sandbox'] }).notNull().default('production'),
    lastPercent: integer('last_percent').notNull().default(0),
    lastState: text('last_state').notNull().default(''),
    startedAt: integer('started_at').notNull(),
  },
  (t) => [uniqueIndex('live_streams_one').on(t.streamRef, t.deviceId)],
);
