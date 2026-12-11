import path from 'node:path';
import { keepListening, nodeSocket, type SocketFactory } from '../activity/socket.js';
import { getSetting, setSetting, type Db } from '../db/index.js';
import { libraryRoots } from './services.js';
import { channels, isHomeAddress, resolutionName, streamFacts, upper, words } from './streamFacts.js';
import type { StreamFact } from '@marquee/shared';

/**
 * Plex and Jellyfin: after Marquee puts something in the library, it asks
 * each media server to scan just that folder, so the title shows up in
 * seconds instead of at the next scheduled scan.
 *
 * Media servers often see the library under another path than Marquee does
 * (Plex might mount it at /movies). Marquee works the server's path out from
 * the library you pick: the folder's place under Marquee's movie or TV folder,
 * put under that library's own folder.
 *
 * Tokens and keys are never sent back to the browser or put in messages.
 */

export type ServerKind = 'plex' | 'jellyfin';

export interface MediaLibrary {
  /** Plex section key, or Jellyfin library id. */
  id: string;
  name: string;
  kind: 'movie' | 'tv' | 'other';
  /** Its folders, as the media server sees them. */
  locations: string[];
}

/** Someone with access to a media server, as its own user list shows them. */
export interface MediaPerson {
  /** Plex account id, or Jellyfin user id. */
  id: string;
  username: string;
  name: string;
  /** Plex: where their picture is. */
  avatar?: string;
}

/** What was (or is being) watched. Episodes carry their show's name. */
export interface WatchItem {
  kind: 'movie' | 'episode';
  title: string;
  show: string | null;
  season: number | null;
  episode: number | null;
  year: number | null;
  tmdbId: number | null;
}
export interface NowPlayingItem extends WatchItem {
  /** The server's id for this stream, needed to stop it. */
  sessionId: string;
  /** The app playing it, e.g. "Plex for Roku". */
  platform: string;
  /** "4k", "1080", "720", "480" or "sd"; null when the server doesn't say. */
  resolution: string | null;
  user: string;
  device: string;
  state: 'playing' | 'paused' | 'buffering';
  /** 0 to 1 */
  progress: number;
  transcoding: boolean;
  /** Why the server is converting it, in plain words; null when it isn't (or doesn't say). */
  convertReason?: string | null;
  /** The title's ids ("tmdb:603", "imdb:tt0133093"): a movie's own, or an episode's show's. */
  keys?: string[];
  /** What the stream is doing, in plain lines. */
  facts?: StreamFact[];
  durationMs?: number | null;
}
export interface PlayRecord extends WatchItem {
  /** The server's id for the person, and the name it shows. */
  userId: string;
  user: string;
  /** The server's id for the item, so a play is never counted twice. */
  key: string;
  playedAt: number;
}

export interface MediaServerApi {
  /** Who is watching right now. */
  nowPlaying(): Promise<NowPlayingItem[]>;
  /** Stops one stream, showing the viewer `message`. Throws MediaServerError if the server says no. */
  stop(sessionId: string, message: string): Promise<void>;
  /**
   * Calls `onHint` the moment the server says something started, paused or
   * stopped playing, so Marquee can look at once instead of waiting for its
   * next check. `onState` says whether that live line is open. Returns a
   * function that closes it. Servers without one just don't offer this.
   */
  watch?(onHint: () => void, onState?: (connected: boolean) => void): () => void;
  /** Finished plays since a time (ms), newest first. */
  history(since: number): Promise<PlayRecord[]>;
  /** The people who can use this server (Plex: you and the friends it's shared with). */
  people(): Promise<MediaPerson[]>;
  /** Name and version, or throws MediaServerError. */
  ping(): Promise<{ name: string; version: string }>;
  libraries(): Promise<MediaLibrary[]>;
  /** Asks the server to scan one folder of one library. */
  scan(library: MediaLibrary, folder: string): Promise<void>;
  /** Watched sync: the server's people, each person's movies and episodes, and ticking one watched or not. */
  watchedUsers?(): Promise<MediaPerson[]>;
  watchedLibrary?(userId: string): Promise<SyncItem[]>;
  setWatched?(userId: string, ref: string, watched: boolean): Promise<void>;
  /** Resume points: sets where someone stopped (ms). */
  setPosition?(userId: string, ref: string, ms: number): Promise<void>;
  /** Every movie (or show) in the server's libraries, with the ids it knows them by. */
  titles?(kind: 'movie' | 'tv'): Promise<ServerTitle[]>;
  /** One item by the server's id, or null when it's gone. */
  item?(ref: string): Promise<ServerTitle | null>;
  /** Where people open this item in the server's own app. `publicUrl` is the address people use, if not Marquee's. */
  webLink?(ref: string, publicUrl: string | null): Promise<string>;
  /** The server's own id (Plex's machine identifier, Jellyfin's server id), for links that open its iPhone app. */
  serverId?(): Promise<string | null>;
  /** Plex: sets an item's labels to exactly these (pass the ones it has, plus new ones). */
  setLabels?(item: ServerTitle, kind: 'movie' | 'tv', labels: string[]): Promise<void>;
}

/** A movie or show on a media server. */
export interface ServerTitle {
  ref: string;
  /** "tmdb:603", "tvdb:371980", "imdb:tt0133093". */
  keys: string[];
  /** Plex: the library it's in (labels are set through it). */
  libraryId?: string;
  /** Plex: its labels. */
  labels?: string[];
}

/** Plex's decisions on a converted stream, in plain words (it gives the decisions, not a reason). */
export function plexConvertReason(t: { videoDecision?: string; audioDecision?: string; subtitleDecision?: string; sourceVideoCodec?: string; videoCodec?: string; sourceAudioCodec?: string; audioCodec?: string } | undefined): string | null {
  if (!t) return null;
  const parts: string[] = [];
  if (t.subtitleDecision === 'burn') parts.push('the subtitles are drawn onto the picture (this device can’t show them itself)');
  if (t.videoDecision === 'transcode') parts.push(t.sourceVideoCodec && t.videoCodec && t.sourceVideoCodec !== t.videoCodec ? `the picture is converted from ${t.sourceVideoCodec.toUpperCase()} to ${t.videoCodec.toUpperCase()}` : 'the picture is converted (often a lower quality setting in the app, or a slow connection)');
  if (t.audioDecision === 'transcode') parts.push(t.sourceAudioCodec && t.audioCodec ? `the sound is converted from ${t.sourceAudioCodec.toUpperCase()} to ${t.audioCodec.toUpperCase()}` : 'the sound is converted');
  if (!parts.length) return null;
  const s = parts.join('; ');
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
}

const JF_REASONS: Record<string, string> = {
  ContainerNotSupported: 'the device can’t open this kind of file',
  VideoCodecNotSupported: 'the device can’t play this picture format',
  AudioCodecNotSupported: 'the device can’t play this sound format',
  SubtitleCodecNotSupported: 'the subtitles have to be drawn onto the picture',
  AudioIsExternal: 'the sound is in a separate file',
  SecondaryAudioNotSupported: 'the device can’t switch to this sound track',
  VideoProfileNotSupported: 'the device can’t play this picture profile',
  VideoLevelNotSupported: 'the device can’t play this picture level',
  VideoResolutionNotSupported: 'the picture is bigger than the device can show',
  VideoBitDepthNotSupported: 'the device can’t play 10-bit picture',
  VideoFramerateNotSupported: 'the device can’t play this frame rate',
  RefFramesNotSupported: 'the device can’t play this encoding',
  AnamorphicVideoNotSupported: 'the device can’t play stretched picture',
  InterlacedVideoNotSupported: 'the device can’t play interlaced picture',
  AudioChannelsNotSupported: 'the device can’t play this many sound channels',
  AudioProfileNotSupported: 'the device can’t play this sound profile',
  AudioSampleRateNotSupported: 'the device can’t play this sound sample rate',
  AudioBitDepthNotSupported: 'the device can’t play this sound bit depth',
  ContainerBitrateExceedsLimit: 'the copy is more than the connection or app’s quality setting allows',
  VideoBitrateNotSupported: 'the picture is more than the connection or app’s quality setting allows',
  AudioBitrateNotSupported: 'the sound is more than the connection allows',
  UnknownVideoStreamInfo: 'Jellyfin couldn’t read the picture',
  UnknownAudioStreamInfo: 'Jellyfin couldn’t read the sound',
  DirectPlayError: 'playing it directly failed',
  VideoRangeTypeNotSupported: 'the device can’t show this HDR',
};

/** Jellyfin's TranscodeReasons, in plain words. */
export function jellyfinConvertReason(reasons: string[] | string | undefined): string | null {
  const list = (Array.isArray(reasons) ? reasons : (reasons ?? '').split(',')).map((r) => r.trim()).filter(Boolean);
  if (!list.length) return null;
  const s = [...new Set(list.map((r) => JF_REASONS[r] ?? r.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()))].join('; ');
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
}

/** One movie or episode as one person sees it, for watched sync. */
export interface SyncItem {
  /** The server's id for it. */
  ref: string;
  /**
   * What it is, in ids both servers know: "m:tmdb:603" for a movie,
   * "e:tvdb:371980:1:2" for an episode (the show's id, season, episode).
   */
  keys: string[];
  watched: boolean;
  title: string;
  /** Where they stopped, in ms (0 = from the start). */
  position?: number;
  /** When they last played it (ms), to tell which server has the newer place. */
  lastPlayed?: number;
}

/** "tmdb://603", "imdb://tt0133093" or a Jellyfin ProviderIds map → "tmdb:603", "imdb:tt0133093". */
function idKeys(ids: Record<string, string | undefined>): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(ids)) {
    const name = k.toLowerCase();
    if (v && ['tmdb', 'tvdb', 'imdb'].includes(name)) out.push(`${name}:${v}`);
  }
  return out;
}
const plexIds = (guids: { id: string }[] | undefined) => Object.fromEntries((guids ?? []).map((g) => g.id.split('://') as [string, string]));
const sxe = (show: string[], s: number | undefined, e: number | undefined) => (s === undefined || e === undefined ? [] : show.map((k) => `e:${k}:${s}:${e}`));

export class MediaServerError extends Error {
  constructor(
    message: string,
    /** The server's HTTP status, when it answered. */
    readonly status?: number,
  ) {
    super(message);
  }
}

async function request(fetchImpl: typeof fetch, label: string, base: string, url: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(15_000) });
  } catch (err) {
    const e = err as { name?: string; cause?: { code?: string } };
    const why = e.name === 'TimeoutError' ? 'no answer in time' : e.cause?.code;
    throw new MediaServerError(`Couldn't reach ${label} at ${base}${why ? ` (${why})` : ''}.`);
  }
  if (res.status === 401 || res.status === 403) throw new MediaServerError(`${label} turned down the ${label === 'Plex' ? 'token' : 'API key'}.`, res.status);
  if (!res.ok) throw new MediaServerError(`${label} answered ${res.status}.`, res.status);
  return res;
}

/** One short name for a picture size. */
export function resolutionLabel(v: string | number | null | undefined): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string' && /^(4k|sd)$/i.test(v)) return v.toLowerCase();
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  // Plex says the height already ("1080"); Jellyfin gives a height too.
  return n >= 2000 ? '4k' : n >= 1000 ? '1080' : n >= 700 ? '720' : n >= 400 ? '480' : 'sd';
}

interface PlexMeta {
  type: string;
  ratingKey?: string | number;
  title: string;
  grandparentTitle?: string;
  parentIndex?: number;
  index?: number;
  year?: number;
  viewOffset?: number;
  duration?: number;
  viewedAt?: number;
  accountID?: number;
  User?: { title?: string };
  Player?: { title?: string; product?: string; platform?: string; state?: string; version?: string; address?: string; local?: boolean };
  Session?: { id?: string; bandwidth?: number; location?: string };
  Media?: PlexMedia[];
  TranscodeSession?: { videoDecision?: string; audioDecision?: string; subtitleDecision?: string; sourceVideoCodec?: string; videoCodec?: string; sourceAudioCodec?: string; audioCodec?: string; transcodeHwRequested?: boolean; transcodeHwEncoding?: string; transcodeHwDecoding?: string };
  lastViewedAt?: number;
  Guid?: { id: string }[];
  viewCount?: number;
  grandparentRatingKey?: string | number;
  Label?: { tag: string }[];
  librarySectionID?: string | number;
}

interface PlexStream {
  streamType?: number;
  selected?: boolean;
  decision?: string;
  displayTitle?: string;
}
interface PlexMedia {
  id?: string | number;
  videoResolution?: string;
  bitrate?: number;
  container?: string;
  videoCodec?: string;
  audioCodec?: string;
  audioChannels?: number;
  Part?: { decision?: string; Stream?: PlexStream[] }[];
}

/** One stream from /status/sessions, with the file's own details (`source`) when it's being converted. */
function plexFacts(m: PlexMeta, source: PlexMeta | null): StreamFact[] {
  const t = m.TranscodeSession;
  const out = m.Media?.[0];
  const file = source?.Media?.find((x) => String(x.id) === String(out?.id)) ?? source?.Media?.[0];
  const streams = (media: PlexMedia | undefined) => media?.Part?.[0]?.Stream ?? [];
  // 1 is picture, 2 is sound, 3 is subtitles.
  const track = (type: number) => streams(file).find((s) => s.streamType === type && (type === 1 || s.selected)) ?? streams(out).find((s) => s.streamType === type && (type === 1 || s.selected));
  const how = t?.videoDecision === 'transcode' || t?.audioDecision === 'transcode' || t?.subtitleDecision === 'burn' ? 'convert' : t ? 'stream' : 'play';
  const res = resolutionLabel(out?.videoResolution);
  const converted = t?.videoDecision === 'transcode';
  const sound = t?.audioDecision === 'transcode';
  const subtitle = track(3);
  return streamFacts({
    how,
    hardware: Boolean(t?.transcodeHwEncoding || t?.transcodeHwDecoding),
    resolution: res,
    kbps: out?.bitrate,
    video: {
      source: track(1)?.displayTitle ?? words(upper(t?.sourceVideoCodec ?? out?.videoCodec), resolutionName(res)),
      output: converted ? words(resolutionName(res), upper(t?.videoCodec ?? out?.videoCodec)) : null,
    },
    audio: {
      source: track(2)?.displayTitle ?? words(upper(t?.sourceAudioCodec ?? out?.audioCodec), channels(out?.audioChannels)),
      output: sound ? words(upper(t?.audioCodec ?? out?.audioCodec), channels(out?.audioChannels)) : null,
    },
    subtitle: subtitle?.displayTitle ? { name: subtitle.displayTitle, burned: t?.subtitleDecision === 'burn' } : null,
    container: { source: upper(file?.container ?? out?.container), output: t ? upper(out?.container) : null },
    bandwidthKbps: m.Session?.bandwidth,
    home: m.Player?.local ?? (m.Session?.location ? m.Session.location === 'lan' : null),
    address: m.Player?.address ?? null,
    app: words(m.Player?.product, m.Player?.version),
  });
}

/** Library details Plex was already asked for, per connection, so a playing title isn't looked up every few seconds. */
const plexLookups = new WeakMap<typeof fetch, Map<string, PlexMeta>>();

const gone = (err: unknown) => err instanceof MediaServerError && (err.status === 404 || err.status === 400);

function plexItem(m: PlexMeta): WatchItem {
  const tmdb = m.Guid?.map((g) => /^tmdb:\/\/(\d+)/.exec(g.id)?.[1]).find(Boolean);
  const ep = m.type === 'episode';
  return { kind: ep ? 'episode' : 'movie', title: m.title, show: ep ? (m.grandparentTitle ?? null) : null, season: ep ? (m.parentIndex ?? null) : null, episode: ep ? (m.index ?? null) : null, year: m.year ?? null, tmdbId: !ep && tmdb ? Number(tmdb) : null };
}

export class PlexServerClient implements MediaServerApi {
  private readonly base: string;
  constructor(
    url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly socket: SocketFactory = nodeSocket,
  ) {
    this.base = url.replace(/\/+$/, '');
  }

  watch(onHint: () => void, onState: (connected: boolean) => void = () => {}): () => void {
    // Plex sends {"NotificationContainer":{"type":"playing", ...}} on every play, pause and stop.
    return keepListening(
      {
        url: `${this.base.replace(/^http/, 'ws')}/:/websockets/notifications?X-Plex-Token=${encodeURIComponent(this.token)}`,
        onMessage: (text) => {
          try {
            if ((JSON.parse(text) as { NotificationContainer?: { type?: string } }).NotificationContainer?.type === 'playing') onHint();
          } catch {
            /* not JSON: ignore */
          }
        },
      },
      onState,
      this.socket,
    );
  }

  async stop(sessionId: string, message: string): Promise<void> {
    await this.get(`/status/sessions/terminate?sessionId=${encodeURIComponent(sessionId)}&reason=${encodeURIComponent(message)}`);
  }

  private get(p: string, token = this.token): Promise<Response> {
    return request(this.fetchImpl, 'Plex', this.base, `${this.base}${p}`, { headers: { Accept: 'application/json', 'X-Plex-Token': token } });
  }

  /** Each person's own key for this server (the owner uses the admin token), from plex.tv's sharing list. */
  private tokens = new Map<string, string>();

  async watchedUsers(): Promise<MediaPerson[]> {
    const h = { Accept: 'application/json', 'X-Plex-Token': this.token, 'X-Plex-Client-Identifier': 'marquee', 'X-Plex-Product': 'Marquee' };
    const me = (await (await request(this.fetchImpl, 'Plex', 'plex.tv', 'https://plex.tv/api/v2/user', { headers: h })).json()) as { id: number; username?: string; title?: string };
    const machine = ((await (await this.get('/')).json()) as { MediaContainer?: { machineIdentifier?: string } }).MediaContainer?.machineIdentifier;
    const people: MediaPerson[] = [{ id: String(me.id), username: me.username || me.title || String(me.id), name: me.title || me.username || String(me.id) }];
    this.tokens = new Map([[String(me.id), this.token]]);
    if (machine) {
      // This list only comes as XML. Each <SharedServer> carries the person's own key for this server.
      const xml = await (await request(this.fetchImpl, 'Plex', 'plex.tv', `https://plex.tv/api/servers/${encodeURIComponent(machine)}/shared_servers`, { headers: { ...h, Accept: 'application/xml' } })).text();
      for (const tag of xml.match(/<SharedServer\b[^>]*>/g) ?? []) {
        const attr = (n: string) => new RegExp(`\\b${n}="([^"]*)"`).exec(tag)?.[1];
        const id = attr('userID');
        const token = attr('accessToken');
        if (!id || !token) continue;
        this.tokens.set(id, token);
        const name = attr('username') || attr('email') || id;
        people.push({ id, username: name, name });
      }
    }
    return people;
  }

  private async tokenFor(userId: string): Promise<string> {
    if (!this.tokens.has(userId)) await this.watchedUsers();
    const t = this.tokens.get(userId);
    if (!t) throw new MediaServerError('Plex doesn’t share this server with that person any more.');
    return t;
  }

  async watchedLibrary(userId: string): Promise<SyncItem[]> {
    const token = await this.tokenFor(userId);
    const list = async (p: string) => ((await (await this.get(p, token)).json()) as { MediaContainer?: { Metadata?: PlexMeta[] } }).MediaContainer?.Metadata ?? [];
    const out: SyncItem[] = [];
    for (const lib of await this.libraries()) {
      const key = encodeURIComponent(lib.id);
      if (lib.kind === 'movie') {
        for (const m of await list(`/library/sections/${key}/all?type=1&includeGuids=1`)) {
          out.push({ ref: String(m.ratingKey), keys: idKeys(plexIds(m.Guid)).map((k) => `m:${k}`), watched: (m.viewCount ?? 0) > 0, title: m.year ? `${m.title} (${m.year})` : m.title, position: m.viewOffset ?? 0, lastPlayed: (m.lastViewedAt ?? 0) * 1000 });
        }
      } else if (lib.kind === 'tv') {
        const shows = new Map((await list(`/library/sections/${key}/all?type=2&includeGuids=1`)).map((m) => [String(m.ratingKey), idKeys(plexIds(m.Guid))]));
        for (const m of await list(`/library/sections/${key}/all?type=4&includeGuids=1`)) {
          const show = shows.get(String(m.grandparentRatingKey)) ?? [];
          out.push({ ref: String(m.ratingKey), keys: sxe(show, m.parentIndex, m.index), watched: (m.viewCount ?? 0) > 0, title: `${m.grandparentTitle ?? ''} S${String(m.parentIndex ?? 0).padStart(2, '0')}E${String(m.index ?? 0).padStart(2, '0')}`, position: m.viewOffset ?? 0, lastPlayed: (m.lastViewedAt ?? 0) * 1000 });
        }
      }
    }
    return out;
  }

  async setWatched(userId: string, ref: string, watched: boolean): Promise<void> {
    await this.get(`/:/${watched ? 'scrobble' : 'unscrobble'}?identifier=com.plexapp.plugins.library&key=${encodeURIComponent(ref)}`, await this.tokenFor(userId));
  }

  async setPosition(userId: string, ref: string, ms: number): Promise<void> {
    await this.get(`/:/progress?identifier=com.plexapp.plugins.library&key=${encodeURIComponent(ref)}&time=${Math.round(ms)}&state=stopped`, await this.tokenFor(userId));
  }

  async ping() {
    const body = (await (await this.get('/')).json()) as { MediaContainer?: { friendlyName?: string; version?: string } };
    if (!body.MediaContainer?.version) throw new MediaServerError(`${this.base} answers, but it isn't a Plex server.`);
    return { name: body.MediaContainer.friendlyName ?? 'Plex', version: body.MediaContainer.version };
  }

  async libraries(): Promise<MediaLibrary[]> {
    type Dir = { key: string; title: string; type: string; Location?: { path: string }[] };
    const body = (await (await this.get('/library/sections')).json()) as { MediaContainer?: { Directory?: Dir[] } };
    return (body.MediaContainer?.Directory ?? []).map((d) => ({
      id: String(d.key),
      name: d.title,
      kind: d.type === 'movie' ? 'movie' : d.type === 'show' ? 'tv' : 'other',
      locations: (d.Location ?? []).map((l) => l.path),
    }));
  }

  private async list<T>(p: string): Promise<T[]> {
    const body = (await (await this.get(p)).json()) as { MediaContainer?: { Metadata?: T[]; Account?: T[] } };
    return body.MediaContainer?.Metadata ?? body.MediaContainer?.Account ?? [];
  }

  /** The library's own entry for an item: its ids and the file's details. Null when it can't be read. */
  private async lookup(ref: string | number | undefined): Promise<PlexMeta | null> {
    if (ref === undefined) return null;
    const seen = plexLookups.get(this.fetchImpl) ?? new Map<string, PlexMeta>();
    plexLookups.set(this.fetchImpl, seen);
    const key = `${this.base}|${ref}`;
    const known = seen.get(key);
    if (known) return known;
    try {
      const meta = (await this.list<PlexMeta>(`/library/metadata/${encodeURIComponent(String(ref))}?includeGuids=1`))[0];
      if (!meta) return null;
      if (seen.size > 200) seen.clear();
      seen.set(key, meta);
      return meta;
    } catch {
      // The stream still shows; it just can't be matched by id this time.
      return null;
    }
  }

  async nowPlaying(): Promise<NowPlayingItem[]> {
    const rows = await this.list<PlexMeta>('/status/sessions?includeGuids=1');
    return Promise.all(
      rows
        .filter((m) => m.type === 'movie' || m.type === 'episode')
        .map(async (m) => {
          const ep = m.type === 'episode';
          let keys = ep ? [] : idKeys(plexIds(m.Guid));
          // A session often leaves the ids out, and never carries the show's: the library has them.
          const source = m.TranscodeSession || (!ep && !keys.length) ? await this.lookup(m.ratingKey) : null;
          if (ep) keys = idKeys(plexIds((await this.lookup(m.grandparentRatingKey))?.Guid));
          else if (!keys.length) keys = idKeys(plexIds(source?.Guid));
          const item = plexItem(m);
          const tmdb = Number(keys.find((k) => k.startsWith('tmdb:'))?.slice(5));
          return {
            ...item,
            tmdbId: item.tmdbId ?? (!ep && tmdb ? tmdb : null),
            keys,
            facts: plexFacts(m, source),
            durationMs: m.duration ?? null,
            sessionId: String(m.Session?.id ?? m.ratingKey ?? ''),
            platform: m.Player?.product || m.Player?.platform || 'an app',
            resolution: resolutionLabel(m.Media?.[0]?.videoResolution),
            user: m.User?.title ?? 'Someone',
            device: m.Player?.title || m.Player?.product || 'a device',
            state: m.Player?.state === 'paused' ? ('paused' as const) : m.Player?.state === 'buffering' ? ('buffering' as const) : ('playing' as const),
            progress: m.duration ? Math.min(1, (m.viewOffset ?? 0) / m.duration) : 0,
            transcoding: Boolean(m.TranscodeSession && m.TranscodeSession.videoDecision !== 'copy'),
            convertReason: plexConvertReason(m.TranscodeSession),
          };
        }),
    );
  }

  async history(since: number): Promise<PlayRecord[]> {
    const names = new Map((await this.list<{ id: number; name: string }>('/accounts')).map((a) => [String(a.id), a.name]));
    const rows = await this.list<PlexMeta>(`/status/sessions/history/all?sort=viewedAt:desc&includeGuids=1&X-Plex-Container-Start=0&X-Plex-Container-Size=2000&viewedAt>=${Math.floor(since / 1000)}`);
    return rows
      .filter((m) => (m.type === 'movie' || m.type === 'episode') && m.viewedAt)
      // Plex keeps history for things since removed, sometimes without a title: name an episode by its number, skip a nameless movie.
      .map((m) => (m.title || m.type !== 'episode' || m.index == null ? m : { ...m, title: `Episode ${m.index}` }))
      .filter((m) => m.title)
      .map((m) => ({ ...plexItem(m), userId: String(m.accountID), user: names.get(String(m.accountID)) ?? `User ${m.accountID}`, key: String(m.ratingKey), playedAt: m.viewedAt! * 1000 }));
  }

  async people(): Promise<MediaPerson[]> {
    // The server's own address doesn't know the sharing list; plex.tv does, and the same token opens it.
    const h = { Accept: 'application/json', 'X-Plex-Token': this.token, 'X-Plex-Client-Identifier': 'marquee', 'X-Plex-Product': 'Marquee' };
    type P = { id: number; username?: string; title?: string; thumb?: string };
    const me = (await (await request(this.fetchImpl, 'Plex', 'plex.tv', 'https://plex.tv/api/v2/user', { headers: h })).json()) as P;
    let friends: P[];
    try {
      // The friends list Seerr and Tautulli read. It only comes as XML: <User id=".." title=".." username=".."/>.
      const xml = await (await request(this.fetchImpl, 'Plex', 'plex.tv', 'https://plex.tv/api/users', { headers: { ...h, Accept: 'application/xml' } })).text();
      friends = (xml.match(/<User\b[^>]*>/g) ?? []).map((tag) => {
        const attr = (n: string) => new RegExp(`\\s${n}="([^"]*)"`).exec(tag)?.[1];
        return { id: Number(attr('id')), username: attr('username') || undefined, title: attr('title') || undefined, thumb: attr('thumb')?.replaceAll('&amp;', '&') };
      });
    } catch {
      // Older accounts: the newer list, which plex.tv has retired for some (it answers 410).
      friends = (await (await request(this.fetchImpl, 'Plex', 'plex.tv', 'https://plex.tv/api/v2/friends', { headers: h })).json()) as P[];
    }
    return [me, ...friends].filter((p) => p.id).map((p) => ({ id: String(p.id), username: p.username || p.title || String(p.id), name: p.title || p.username || String(p.id), ...(p.thumb ? { avatar: p.thumb } : {}) }));
  }

  async scan(library: MediaLibrary, folder: string): Promise<void> {
    await this.get(`/library/sections/${encodeURIComponent(library.id)}/refresh?path=${encodeURIComponent(folder)}`);
  }

  async titles(kind: 'movie' | 'tv'): Promise<ServerTitle[]> {
    const out: ServerTitle[] = [];
    for (const lib of (await this.libraries()).filter((l) => l.kind === kind)) {
      const body = (await (await this.get(`/library/sections/${encodeURIComponent(lib.id)}/all?type=${kind === 'movie' ? 1 : 2}&includeGuids=1`)).json()) as { MediaContainer?: { Metadata?: PlexMeta[] } };
      for (const m of body.MediaContainer?.Metadata ?? []) out.push({ ref: String(m.ratingKey), keys: idKeys(plexIds(m.Guid)), libraryId: lib.id });
    }
    return out;
  }

  async item(ref: string): Promise<ServerTitle | null> {
    try {
      const body = (await (await this.get(`/library/metadata/${encodeURIComponent(ref)}?includeGuids=1`)).json()) as { MediaContainer?: { Metadata?: PlexMeta[] } };
      const m = body.MediaContainer?.Metadata?.[0];
      if (!m) return null;
      return { ref: String(m.ratingKey ?? ref), keys: idKeys(plexIds(m.Guid)), libraryId: m.librarySectionID === undefined ? undefined : String(m.librarySectionID), labels: (m.Label ?? []).map((l) => l.tag) };
    } catch (err) {
      if (gone(err)) return null;
      throw err;
    }
  }

  async serverId(): Promise<string | null> {
    const body = (await (await this.get('/')).json()) as { MediaContainer?: { machineIdentifier?: string } };
    return body.MediaContainer?.machineIdentifier ?? null;
  }

  async webLink(ref: string): Promise<string> {
    const id = await this.serverId();
    if (!id) throw new MediaServerError(`${this.base} didn't say which Plex server it is.`);
    return `https://app.plex.tv/desktop/#!/server/${encodeURIComponent(id)}/details?key=${encodeURIComponent(`/library/metadata/${ref}`)}`;
  }

  async setLabels(item: ServerTitle, kind: 'movie' | 'tv', labels: string[]): Promise<void> {
    if (!item.libraryId) throw new MediaServerError('Plex didn’t say which library that title is in.');
    // Plex replaces the whole list with what's sent, so every label goes, old and new.
    const q = new URLSearchParams({ type: kind === 'movie' ? '1' : '2', id: item.ref, 'label.locked': '1' });
    labels.forEach((l, i) => q.set(`label[${i}].tag.tag`, l));
    await request(this.fetchImpl, 'Plex', this.base, `${this.base}/library/sections/${encodeURIComponent(item.libraryId)}/all?${q}`, {
      method: 'PUT',
      headers: { Accept: 'application/json', 'X-Plex-Token': this.token },
    });
  }
}

interface JfItem {
  Id?: string;
  Type: string;
  Name: string;
  SeriesName?: string;
  ParentIndexNumber?: number;
  IndexNumber?: number;
  ProductionYear?: number;
  RunTimeTicks?: number;
  Height?: number;
  ProviderIds?: Record<string, string>;
  UserData?: { LastPlayedDate?: string; Played?: boolean; PlaybackPositionTicks?: number };
  SeriesId?: string;
  Container?: string;
  MediaStreams?: { Type?: string; Index?: number; DisplayTitle?: string; BitRate?: number }[];
}

interface JfSession {
  Id?: string;
  UserName?: string;
  DeviceName?: string;
  Client?: string;
  ApplicationVersion?: string;
  RemoteEndPoint?: string;
  NowPlayingItem?: JfItem;
  PlayState?: { PositionTicks?: number; IsPaused?: boolean; PlayMethod?: string; AudioStreamIndex?: number; SubtitleStreamIndex?: number };
  TranscodingInfo?: { TranscodeReasons?: string[] | string; VideoCodec?: string; AudioCodec?: string; Container?: string; Bitrate?: number; Height?: number; AudioChannels?: number; IsVideoDirect?: boolean; IsAudioDirect?: boolean; HardwareAccelerationType?: string };
}

function jfFacts(s: JfSession): StreamFact[] {
  const item = s.NowPlayingItem!;
  const t = s.PlayState?.PlayMethod === 'Transcode' ? s.TranscodingInfo : undefined;
  const track = (type: string, index?: number) => item.MediaStreams?.find((x) => x.Type === type && (index === undefined || x.Index === index));
  const video = track('Video');
  const subtitle = s.PlayState?.SubtitleStreamIndex !== undefined && s.PlayState.SubtitleStreamIndex >= 0 ? track('Subtitle', s.PlayState.SubtitleStreamIndex) : undefined;
  const res = resolutionLabel(t?.Height ?? item.Height);
  const how = s.PlayState?.PlayMethod === 'Transcode' ? (t?.IsVideoDirect && t.IsAudioDirect ? 'stream' : 'convert') : s.PlayState?.PlayMethod === 'DirectStream' ? 'stream' : 'play';
  return streamFacts({
    how,
    hardware: Boolean(t?.HardwareAccelerationType && t.HardwareAccelerationType !== 'none'),
    resolution: res,
    kbps: (t?.Bitrate ?? video?.BitRate ?? 0) / 1000,
    video: { source: video?.DisplayTitle ?? resolutionName(resolutionLabel(item.Height)), output: t && !t.IsVideoDirect ? words(resolutionName(res), upper(t.VideoCodec)) : null },
    audio: { source: track('Audio', s.PlayState?.AudioStreamIndex)?.DisplayTitle ?? null, output: t && !t.IsAudioDirect ? words(upper(t.AudioCodec), channels(t.AudioChannels)) : null },
    subtitle: subtitle?.DisplayTitle ? { name: subtitle.DisplayTitle } : null,
    container: { source: upper(item.Container), output: upper(t?.Container) },
    home: s.RemoteEndPoint ? isHomeAddress(s.RemoteEndPoint) : null,
    address: s.RemoteEndPoint ?? null,
    app: words(s.Client, s.ApplicationVersion),
  });
}

function jfItem(i: JfItem): WatchItem {
  const ep = i.Type === 'Episode';
  return { kind: ep ? 'episode' : 'movie', title: i.Name, show: ep ? (i.SeriesName ?? null) : null, season: ep ? (i.ParentIndexNumber ?? null) : null, episode: ep ? (i.IndexNumber ?? null) : null, year: i.ProductionYear ?? null, tmdbId: !ep && i.ProviderIds?.Tmdb ? Number(i.ProviderIds.Tmdb) : null };
}

/** Each show's ids, per connection. */
const jfShows = new WeakMap<typeof fetch, Map<string, string[]>>();

export class JellyfinClient implements MediaServerApi {
  private readonly base: string;
  constructor(
    url: string,
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly socket: SocketFactory = nodeSocket,
  ) {
    this.base = url.replace(/\/+$/, '');
  }

  watch(onHint: () => void, onState: (connected: boolean) => void = () => {}): () => void {
    // Jellyfin sends the whole session list every few seconds once we ask for it, and
    // straight away on changes. We use each message as a nudge and read the list ourselves.
    return keepListening(
      {
        url: `${this.base.replace(/^http/, 'ws')}/socket?api_key=${encodeURIComponent(this.apiKey)}&deviceId=marquee`,
        onOpen: (s) => s.send(JSON.stringify({ MessageType: 'SessionsStart', Data: '0,5000' })),
        onMessage: (text) => {
          try {
            if ((JSON.parse(text) as { MessageType?: string }).MessageType === 'Sessions') onHint();
          } catch {
            /* not JSON: ignore */
          }
        },
      },
      onState,
      this.socket,
    );
  }

  async stop(sessionId: string, message: string): Promise<void> {
    const id = encodeURIComponent(sessionId);
    const json = { 'Content-Type': 'application/json' };
    if (message) await this.send(`/Sessions/${id}/Message`, { method: 'POST', headers: json, body: JSON.stringify({ Header: 'Playback stopped', Text: message, TimeoutMs: 10_000 }) }).catch(() => {});
    await this.send(`/Sessions/${id}/Playing/Stop`, { method: 'POST' });
  }

  private send(p: string, init: RequestInit = {}): Promise<Response> {
    const headers = { Accept: 'application/json', Authorization: `MediaBrowser Token="${this.apiKey}"`, ...(init.headers as Record<string, string>) };
    return request(this.fetchImpl, 'Jellyfin', this.base, `${this.base}${p}`, { ...init, headers });
  }

  async ping() {
    const info = (await (await this.send('/System/Info')).json()) as { ServerName?: string; Version?: string; ProductName?: string };
    if (!info.Version) throw new MediaServerError(`${this.base} answers, but it isn't a Jellyfin server.`);
    return { name: info.ServerName ?? 'Jellyfin', version: info.Version };
  }

  async libraries(): Promise<MediaLibrary[]> {
    type Folder = { Name: string; ItemId: string; CollectionType?: string; Locations?: string[] };
    const rows = (await (await this.send('/Library/VirtualFolders')).json()) as Folder[];
    return rows.map((f) => ({
      id: f.ItemId,
      name: f.Name,
      kind: f.CollectionType === 'movies' ? 'movie' : f.CollectionType === 'tvshows' ? 'tv' : 'other',
      locations: f.Locations ?? [],
    }));
  }

  private async showKeys(seriesId: string | undefined): Promise<string[]> {
    if (!seriesId) return [];
    const seen = jfShows.get(this.fetchImpl) ?? new Map<string, string[]>();
    jfShows.set(this.fetchImpl, seen);
    const key = `${this.base}|${seriesId}`;
    const known = seen.get(key);
    if (known) return known;
    const found = (await this.item(seriesId).catch(() => null))?.keys;
    if (!found) return [];
    if (seen.size > 200) seen.clear();
    seen.set(key, found);
    return found;
  }

  async nowPlaying(): Promise<NowPlayingItem[]> {
    const rows = (await (await this.send('/Sessions')).json()) as JfSession[];
    return Promise.all(
      rows
        .filter((r) => r.NowPlayingItem && (r.NowPlayingItem.Type === 'Movie' || r.NowPlayingItem.Type === 'Episode'))
        .map(async (r) => {
          const i = r.NowPlayingItem!;
          // An episode carries its own ids; the show's are on the show.
          const keys = i.Type === 'Episode' ? await this.showKeys(i.SeriesId) : idKeys(i.ProviderIds ?? {});
          return {
            ...jfItem(i),
            keys,
            facts: jfFacts(r),
            durationMs: i.RunTimeTicks ? Math.round(i.RunTimeTicks / 10_000) : null,
            sessionId: r.Id ?? '',
            platform: r.Client || 'an app',
            resolution: resolutionLabel(i.Height),
            user: r.UserName ?? 'Someone',
            device: r.DeviceName || r.Client || 'a device',
            state: r.PlayState?.IsPaused ? ('paused' as const) : ('playing' as const),
            progress: i.RunTimeTicks ? Math.min(1, (r.PlayState?.PositionTicks ?? 0) / i.RunTimeTicks) : 0,
            transcoding: r.PlayState?.PlayMethod === 'Transcode',
            convertReason: r.PlayState?.PlayMethod === 'Transcode' ? jellyfinConvertReason(r.TranscodingInfo?.TranscodeReasons) : null,
          };
        }),
    );
  }

  async history(since: number): Promise<PlayRecord[]> {
    const users = (await (await this.send('/Users')).json()) as { Id: string; Name: string }[];
    const out: PlayRecord[] = [];
    for (const u of users) {
      const q = 'Recursive=true&Filters=IsPlayed&IncludeItemTypes=Movie,Episode&SortBy=DatePlayed&SortOrder=Descending&Limit=300&Fields=ProviderIds&EnableUserData=true';
      const body = (await (await this.send(`/Users/${encodeURIComponent(u.Id)}/Items?${q}`)).json()) as { Items?: JfItem[] };
      for (const i of body.Items ?? []) {
        const at = i.UserData?.LastPlayedDate ? Date.parse(i.UserData.LastPlayedDate) : NaN;
        if (Number.isFinite(at) && at >= since && i.Name) out.push({ ...jfItem(i), userId: u.Id, user: u.Name, key: i.Id ?? '', playedAt: at });
      }
    }
    return out.sort((a, b) => b.playedAt - a.playedAt);
  }

  async people(): Promise<MediaPerson[]> {
    type U = { Id: string; Name: string; Policy?: { IsDisabled?: boolean } };
    const rows = (await (await this.send('/Users')).json()) as U[];
    return rows.filter((u) => !u.Policy?.IsDisabled).map((u) => ({ id: u.Id, username: u.Name, name: u.Name }));
  }

  watchedUsers(): Promise<MediaPerson[]> {
    return this.people();
  }

  async watchedLibrary(userId: string): Promise<SyncItem[]> {
    const items = async (types: string) =>
      ((await (await this.send(`/Users/${encodeURIComponent(userId)}/Items?Recursive=true&IncludeItemTypes=${types}&Fields=ProviderIds&EnableUserData=true`)).json()) as { Items?: JfItem[] }).Items ?? [];
    const shows = new Map((await items('Series')).map((i) => [i.Id ?? '', idKeys(i.ProviderIds ?? {})]));
    return (await items('Movie,Episode')).map((i) => {
      const ep = i.Type === 'Episode';
      return {
        ref: i.Id ?? '',
        keys: ep ? sxe(shows.get(i.SeriesId ?? '') ?? [], i.ParentIndexNumber, i.IndexNumber) : idKeys(i.ProviderIds ?? {}).map((k) => `m:${k}`),
        watched: Boolean(i.UserData?.Played),
        position: Math.round((i.UserData?.PlaybackPositionTicks ?? 0) / 10_000),
        lastPlayed: i.UserData?.LastPlayedDate ? Date.parse(i.UserData.LastPlayedDate) || 0 : 0,
        title: ep ? `${i.SeriesName ?? ''} S${String(i.ParentIndexNumber ?? 0).padStart(2, '0')}E${String(i.IndexNumber ?? 0).padStart(2, '0')}` : i.ProductionYear ? `${i.Name} (${i.ProductionYear})` : i.Name,
      };
    });
  }

  async setWatched(userId: string, ref: string, watched: boolean): Promise<void> {
    await this.send(`/Users/${encodeURIComponent(userId)}/PlayedItems/${encodeURIComponent(ref)}`, { method: watched ? 'POST' : 'DELETE' });
  }

  async setPosition(userId: string, ref: string, ms: number): Promise<void> {
    await this.send(`/Users/${encodeURIComponent(userId)}/Items/${encodeURIComponent(ref)}/UserData`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ PlaybackPositionTicks: Math.round(ms * 10_000) }),
    });
  }

  async titles(kind: 'movie' | 'tv'): Promise<ServerTitle[]> {
    const body = (await (await this.send(`/Items?Recursive=true&IncludeItemTypes=${kind === 'movie' ? 'Movie' : 'Series'}&Fields=ProviderIds`)).json()) as { Items?: JfItem[] };
    return (body.Items ?? []).filter((i) => i.Id).map((i) => ({ ref: i.Id!, keys: idKeys(i.ProviderIds ?? {}) }));
  }

  async item(ref: string): Promise<ServerTitle | null> {
    try {
      const body = (await (await this.send(`/Items?Ids=${encodeURIComponent(ref)}&Fields=ProviderIds`)).json()) as { Items?: JfItem[] };
      const i = body.Items?.[0];
      return i?.Id ? { ref: i.Id, keys: idKeys(i.ProviderIds ?? {}) } : null;
    } catch (err) {
      if (gone(err)) return null;
      throw err;
    }
  }

  async serverId(): Promise<string | null> {
    return ((await (await this.send('/System/Info/Public')).json()) as { Id?: string }).Id ?? null;
  }

  async webLink(ref: string, publicUrl: string | null): Promise<string> {
    const id = await this.serverId();
    const base = (publicUrl || this.base).replace(/\/+$/, '');
    return `${base}/web/#/details?id=${encodeURIComponent(ref)}${id ? `&serverId=${encodeURIComponent(id)}` : ''}`;
  }

  async scan(_library: MediaLibrary, folder: string): Promise<void> {
    await this.send('/Library/Media/Updated', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ Updates: [{ Path: folder, UpdateType: 'Created' }] }),
    });
  }
}

// ---------------------------------------------------------------- settings

export interface MediaServerSettings {
  url: string | null;
  secret: string | null;
  /** Library ids picked for movies and TV; null means "pick for me". */
  movieLibrary: string | null;
  tvLibrary: string | null;
  /** Jellyfin: the address people open it at (for "Watch in Jellyfin"), when not the one Marquee uses. */
  publicUrl: string | null;
}

const key = (kind: ServerKind, field: string) => `services.${kind}_${field}`;

export function readMediaServer(db: Db, kind: ServerKind): MediaServerSettings {
  const get = (f: string) => getSetting(db, key(kind, f)) || null;
  return { url: get('url'), secret: get(kind === 'plex' ? 'token' : 'api_key'), movieLibrary: get('movie_library'), tvLibrary: get('tv_library'), publicUrl: get('public_url') };
}

/** `undefined` leaves a field alone; `null` or "" clears it. A saved secret is forgotten when the address changes without a new one. */
export function writeMediaServer(db: Db, kind: ServerKind, v: Partial<MediaServerSettings>): void {
  const saved = readMediaServer(db, kind);
  const secretKey = key(kind, kind === 'plex' ? 'token' : 'api_key');
  if (v.url !== undefined) {
    const url = (v.url ?? '').trim().replace(/\/+$/, '');
    if (url !== (saved.url ?? '') && v.secret === undefined) setSetting(db, secretKey, '');
    setSetting(db, key(kind, 'url'), url);
  }
  if (v.secret !== undefined) setSetting(db, secretKey, (v.secret ?? '').trim());
  if (v.movieLibrary !== undefined) setSetting(db, key(kind, 'movie_library'), v.movieLibrary ?? '');
  if (v.tvLibrary !== undefined) setSetting(db, key(kind, 'tv_library'), v.tvLibrary ?? '');
  if (v.publicUrl !== undefined) setSetting(db, key(kind, 'public_url'), (v.publicUrl ?? '').trim().replace(/\/+$/, ''));
}

/**
 * The library to scan for movies or TV: the one you picked, or else the only
 * one of that kind, or the one whose folder ends like Marquee's (".../movies").
 */
export function pickLibrary(libraries: MediaLibrary[], kind: 'movie' | 'tv', picked: string | null, marqueeRoot: string): MediaLibrary | null {
  if (picked) return libraries.find((l) => l.id === picked) ?? null;
  const ofKind = libraries.filter((l) => l.kind === kind);
  if (ofKind.length <= 1) return ofKind[0] ?? null;
  const tail = path.posix.basename(marqueeRoot);
  return ofKind.find((l) => l.locations.some((x) => path.posix.basename(x.replace(/\/+$/, '')) === tail)) ?? ofKind[0]!;
}

/**
 * The folder as the media server sees it: its place under Marquee's library
 * folder, put under the library's own folder. Uses the library folder that
 * ends like Marquee's, or the first.
 */
export function serverPath(folder: string, marqueeRoot: string, library: MediaLibrary): string {
  const rel = path.posix.relative(marqueeRoot, folder);
  if (rel.startsWith('..') || path.posix.isAbsolute(rel)) return folder;
  if (library.locations.some((l) => l.replace(/\/+$/, '') === marqueeRoot)) return folder; // same paths on both sides
  const tail = path.posix.basename(marqueeRoot);
  const base = (library.locations.find((l) => path.posix.basename(l.replace(/\/+$/, '')) === tail) ?? library.locations[0] ?? marqueeRoot).replace(/\/+$/, '');
  return rel ? `${base}/${rel}` : base;
}

export interface ScanOutcome {
  /** "Plex", "Jellyfin": servers that were asked to scan. */
  told: string[];
  /** Plain messages for servers that couldn't be told. */
  failed: string[];
}

/** Asks every connected media server to scan these folders. Never throws. */
export async function tellMediaServers(
  db: Db,
  clients: { plexServer(url: string, token: string): MediaServerApi; jellyfin(url: string, key: string): MediaServerApi },
  kind: 'movie' | 'tv',
  folders: string[],
): Promise<ScanOutcome> {
  const out: ScanOutcome = { told: [], failed: [] };
  const roots = libraryRoots(db);
  const root = kind === 'movie' ? roots.movies : roots.tv;
  for (const server of ['plex', 'jellyfin'] as const) {
    const s = readMediaServer(db, server);
    if (!s.url || !s.secret) continue;
    const label = server === 'plex' ? 'Plex' : 'Jellyfin';
    const api = server === 'plex' ? clients.plexServer(s.url, s.secret) : clients.jellyfin(s.url, s.secret);
    try {
      const lib = pickLibrary(await api.libraries(), kind, kind === 'movie' ? s.movieLibrary : s.tvLibrary, root);
      if (!lib) {
        out.failed.push(`${label} has no ${kind === 'movie' ? 'movie' : 'TV'} library. Pick one in Settings → Services.`);
        continue;
      }
      for (const f of [...new Set(folders)]) await api.scan(lib, serverPath(f, root, lib));
      out.told.push(label);
    } catch (err) {
      out.failed.push(err instanceof MediaServerError ? err.message : `${label}: ${(err as Error).message}`);
    }
  }
  return out;
}

/**
 * Jellyfin sign-in: asks Jellyfin to check a username and password. Returns the
 * person's Jellyfin id, or null when Jellyfin says no. The password is passed
 * straight through and never stored or logged.
 */
export async function jellyfinCheckLogin(url: string, username: string, password: string, fetchImpl: typeof fetch = fetch): Promise<{ id: string; name: string } | null> {
  const base = url.replace(/\/+$/, '');
  let res: Response;
  try {
    res = await fetchImpl(`${base}/Users/AuthenticateByName`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: 'MediaBrowser Client="Marquee", Device="Marquee", DeviceId="marquee", Version="1"',
      },
      body: JSON.stringify({ Username: username, Pw: password }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new MediaServerError(`Couldn't reach Jellyfin at ${base}.`);
  }
  if (res.status === 401 || res.status === 400 || res.status === 403) return null;
  if (!res.ok) throw new MediaServerError(`Jellyfin answered ${res.status}.`);
  const body = (await res.json()) as { User?: { Id?: string; Name?: string } };
  return body.User?.Id ? { id: body.User.Id, name: body.User.Name ?? username } : null;
}
