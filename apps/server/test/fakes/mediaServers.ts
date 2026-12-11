import { MediaServerError, type MediaLibrary, type MediaPerson, type NowPlayingItem, type PlayRecord, type MediaServerApi, type ServerTitle, type SyncItem } from '../../src/library/mediaServers.js';

/** A fake Plex or Jellyfin for tests and demo mode: its libraries, and every scan it was asked for. No network. */
export class FakeMediaServer {
  name: string;
  secret: string;
  libs: MediaLibrary[];
  scans: { library: string; folder: string }[] = [];
  fail: string | null = null;
  people: MediaPerson[] = [];
  playing: NowPlayingItem[] = [];
  plays: PlayRecord[] = [];
  /** Watched sync: each person's movies and episodes (by server user id), and every tick asked for. */
  watched = new Map<string, SyncItem[]>();
  ticks: { user: string; ref: string; watched: boolean }[] = [];
  positions: { user: string; ref: string; ms: number }[] = [];
  failTick: string | null = null;
  /** Streams stopped by an admin: session id and the message shown. */
  stopped: { sessionId: string; message: string }[] = [];
  /** Set to make stopping fail this way. */
  failStop: string | null = null;
  /** Movies and shows in the server's libraries, with their ids and (Plex) labels. */
  titleList: (ServerTitle & { kind: 'movie' | 'tv' })[] = [];
  /** How many times the whole list was read. */
  titleReads = 0;
  /** Each time labels were set: the item and the full list sent. */
  labelSets: { ref: string; labels: string[] }[] = [];
  private hints = new Set<() => void>();
  /** Pretends the server just pushed "something changed". */
  hint(): void {
    for (const h of this.hints) h();
  }
  /** How many live lines are open. */
  get watchers(): number {
    return this.hints.size;
  }

  constructor(kind: 'plex' | 'jellyfin', libs?: MediaLibrary[]) {
    this.name = kind === 'plex' ? 'Plex' : 'Jellyfin';
    this.secret = kind === 'plex' ? 'plex-token' : 'jellyfin-key';
    // Plex here sees the library under /media, Jellyfin under /data like Marquee.
    this.libs = libs ?? (kind === 'plex'
      ? [
          { id: '1', name: 'Movies', kind: 'movie', locations: ['/media/movies'] },
          { id: '2', name: 'TV Shows', kind: 'tv', locations: ['/media/tv'] },
          { id: '3', name: 'Music', kind: 'other', locations: ['/media/music'] },
        ]
      : [
          { id: 'a1', name: 'Movies', kind: 'movie', locations: ['/data/media/movies'] },
          { id: 'b2', name: 'Shows', kind: 'tv', locations: ['/data/media/tv'] },
        ]);
  }

  as(_url: string, secret: string): MediaServerApi {
    const gate = () => {
      if (this.fail) throw new MediaServerError(this.fail);
      if (secret !== this.secret) throw new MediaServerError(`${this.name} turned down the ${this.name === 'Plex' ? 'token' : 'API key'}.`);
    };
    return {
      ping: async () => {
        gate();
        return { name: `Josh's ${this.name}`, version: this.name === 'Plex' ? '1.41.3' : '10.10.3' };
      },
      stop: async (sessionId, message) => {
        gate();
        if (this.failStop) throw new MediaServerError(this.failStop);
        this.stopped.push({ sessionId, message });
        this.playing = this.playing.filter((p) => p.sessionId !== sessionId);
      },
      watch: (onHint, onState) => {
        this.hints.add(onHint);
        onState?.(true);
        return () => void this.hints.delete(onHint);
      },
      nowPlaying: async () => {
        gate();
        return structuredClone(this.playing);
      },
      history: async (since) => {
        gate();
        return structuredClone(this.plays.filter((p) => p.playedAt >= since));
      },
      people: async () => {
        gate();
        return structuredClone(this.people);
      },
      libraries: async () => {
        gate();
        return structuredClone(this.libs);
      },
      scan: async (library, folder) => {
        gate();
        this.scans.push({ library: library.id, folder });
      },
      watchedUsers: async () => {
        gate();
        return structuredClone(this.people);
      },
      watchedLibrary: async (userId) => {
        gate();
        return structuredClone(this.watched.get(userId) ?? []);
      },
      setWatched: async (userId, ref, watched) => {
        gate();
        if (this.failTick && ref === this.failTick) throw new MediaServerError('No such item.');
        this.ticks.push({ user: userId, ref, watched });
        const item = this.watched.get(userId)?.find((i) => i.ref === ref);
        if (item) item.watched = watched;
      },
      setPosition: async (userId, ref, ms) => {
        gate();
        this.positions.push({ user: userId, ref, ms });
        const item = this.watched.get(userId)?.find((i) => i.ref === ref);
        if (item) item.position = ms;
      },
      titles: async (kind) => {
        gate();
        this.titleReads++;
        return structuredClone(this.titleList.filter((t) => t.kind === kind).map(({ kind: _k, labels: _l, ...t }) => t));
      },
      item: async (ref) => {
        gate();
        const t = this.titleList.find((x) => x.ref === ref);
        if (!t) return null;
        const { kind: _k, ...rest } = structuredClone(t);
        return rest;
      },
      webLink: async (ref, publicUrl) => {
        gate();
        return this.name === 'Plex'
          ? `https://app.plex.tv/desktop/#!/server/fake-machine/details?key=${encodeURIComponent(`/library/metadata/${ref}`)}`
          : `${publicUrl ?? 'http://jf:8096'}/web/#/details?id=${ref}&serverId=fake-server`;
      },
      serverId: async () => {
        gate();
        return this.name === 'Plex' ? 'fake-machine' : 'fake-server';
      },
      ...(this.name === 'Plex'
        ? {
            setLabels: async (item: ServerTitle, _kind: 'movie' | 'tv', labels: string[]) => {
              gate();
              this.labelSets.push({ ref: item.ref, labels: [...labels] });
              const t = this.titleList.find((x) => x.ref === item.ref);
              if (t) t.labels = [...labels];
            },
          }
        : {}),
    };
  }
}
