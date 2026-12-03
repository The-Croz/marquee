import path from 'node:path';
import { and, eq, gte, inArray, like, lt } from 'drizzle-orm';
import type { MissingFileView } from '@marquee/shared';
import type { Db } from '../db/index.js';
import { episodes, mediaFiles, missingFiles, movies, series, type MediaFile, type MissingFile } from '../db/schema.js';
import { HttpError } from '../http.js';
import { notifyAdmins, type NotifyDeps } from '../notify/service.js';

/**
 * Files that disappeared from the library folders.
 *
 * After each scan, a file Marquee knew about that wasn't seen again is either
 * **moved** (a file of the same size turned up somewhere new in the same scan)
 * or **missing**. Missing files are kept here, and admins are told, instead of
 * being quietly forgotten. While a file is missing Marquee doesn't look for a
 * new copy of it by itself: an admin chooses "Look for a new copy" or "Let it
 * go" (stop wanting it). A missing file that comes back, or is replaced by an
 * import, drops off the list by itself.
 */

export interface MovedFile {
  from: MediaFile;
  to: MediaFile;
}

export interface GoneResult {
  missing: MissingFile[];
  moved: MovedFile[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const epList = (s: string | null) => (s ? (JSON.parse(s) as number[]) : []);
const epLabel = (season: number | null, eps: number[]) => (season === null ? '' : `S${pad(season)}${eps.map((e) => `E${pad(e)}`).join('')}`);
const sameOwner = (a: Pick<MediaFile, 'movieId' | 'seriesId'>, b: Pick<MediaFile, 'movieId' | 'seriesId'>) => a.movieId === b.movieId && a.seriesId === b.seriesId;

/**
 * Sorts the files under `roots` that this scan didn't see into moved and
 * missing, records the missing ones, and forgets the old records. Only
 * Marquee's records change; nothing on disk is touched.
 *
 * `knownBefore` is every path Marquee had before the scan, so a file seen for
 * the first time can be told apart from one it already knew.
 */
export function settleGoneFiles(db: Db, opts: { roots: string[]; startedAt: number; knownBefore: Set<string>; now: number }): GoneResult {
  const result: GoneResult = { missing: [], moved: [] };
  for (const root of opts.roots) {
    const prefix = root.replace(/\/+$/, '') + '/%';
    const stale = db.select().from(mediaFiles).where(and(like(mediaFiles.path, prefix), lt(mediaFiles.seenAt, opts.startedAt))).all();
    if (!stale.length) continue;
    const fresh = db
      .select()
      .from(mediaFiles)
      .where(and(like(mediaFiles.path, prefix), gte(mediaFiles.seenAt, opts.startedAt)))
      .all()
      .filter((f) => !opts.knownBefore.has(f.path));
    const used = new Set<number>();
    for (const f of stale) {
      const same = fresh.filter((n) => !used.has(n.id) && n.size === f.size);
      const to = same.find((n) => sameOwner(n, f)) ?? same[0];
      if (to) {
        used.add(to.id);
        result.moved.push({ from: f, to });
        continue;
      }
      const row = db
        .insert(missingFiles)
        .values({ path: f.path, movieId: f.movieId, seriesId: f.seriesId, season: f.season, episodes: f.episodes, size: f.size, resolution: f.resolution, missingSince: opts.now })
        .onConflictDoNothing()
        .returning()
        .get();
      if (row) result.missing.push(row);
    }
    db.delete(mediaFiles).where(inArray(mediaFiles.id, stale.map((f) => f.id))).run();
  }
  // Something already on the list may be back (or replaced by an import), which settles it.
  const settled = new Set(settleFound(db));
  result.missing = result.missing.filter((m) => !settled.has(m.id));
  return result;
}

/** Drops missing files the library has a file for again. Returns the ids it dropped. */
export function settleFound(db: Db): number[] {
  const rows = db.select().from(missingFiles).all();
  if (!rows.length) return [];
  const done: number[] = [];
  const seriesIds = [...new Set(rows.map((r) => r.seriesId).filter((id): id is number => id !== null))];
  const movieIds = [...new Set(rows.map((r) => r.movieId).filter((id): id is number => id !== null))];
  const moviesWithFiles = new Set(
    movieIds.length ? db.selectDistinct({ id: mediaFiles.movieId }).from(mediaFiles).where(inArray(mediaFiles.movieId, movieIds)).all().map((r) => r.id) : [],
  );
  const have = new Set<string>();
  if (seriesIds.length) {
    for (const f of db.select({ s: mediaFiles.seriesId, season: mediaFiles.season, eps: mediaFiles.episodes }).from(mediaFiles).where(inArray(mediaFiles.seriesId, seriesIds)).all()) {
      for (const e of epList(f.eps)) have.add(`${f.s}:${f.season}:${e}`);
    }
  }
  for (const r of rows) {
    const back = r.movieId !== null ? moviesWithFiles.has(r.movieId) : r.seriesId !== null && epList(r.episodes).every((e) => have.has(`${r.seriesId}:${r.season}:${e}`));
    if (back) done.push(r.id);
  }
  if (done.length) db.delete(missingFiles).where(inArray(missingFiles.id, done)).run();
  return done;
}

interface Owner {
  title: string;
  detail: string | null;
  href: string;
  posterPath: string | null;
}

function ownerOf(db: Db, f: Pick<MissingFile, 'movieId' | 'seriesId' | 'season' | 'episodes'>): Owner {
  if (f.movieId !== null) {
    const m = db.select().from(movies).where(eq(movies.id, f.movieId)).get();
    return { title: m ? (m.year ? `${m.title} (${m.year})` : m.title) : 'A movie', detail: null, href: `/movies/${f.movieId}`, posterPath: m?.posterPath ?? null };
  }
  const s = f.seriesId !== null ? db.select().from(series).where(eq(series.id, f.seriesId)).get() : undefined;
  const detail = epLabel(f.season, epList(f.episodes)) || null;
  return { title: s?.title ?? 'A show', detail, href: `/shows/${f.seriesId}`, posterPath: s?.posterPath ?? null };
}

const named = (o: Owner) => (o.detail ? `${o.title} ${o.detail}` : o.title);
const count = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`;

/** A short list for a message: the first few, then "and N more". */
function few(items: string[], max = 5): string {
  const unique = [...new Set(items)];
  return unique.length <= max ? unique.join(', ') : `${unique.slice(0, max).join(', ')} and ${unique.length - max} more`;
}

/** Tells admins what a scan found gone: one message for missing files, one for moved ones. */
export async function tellAboutGone(deps: NotifyDeps, gone: GoneResult): Promise<void> {
  const { db } = deps;
  if (gone.missing.length) {
    await notifyAdmins(deps, 'files_missing', {
      vars: {
        count: count(gone.missing.length),
        titles: few(gone.missing.map((m) => named(ownerOf(db, m)))),
        files: few(gone.missing.map((m) => path.basename(m.path))),
      },
      link: '/library/missing',
    });
  }
  if (gone.moved.length) {
    await notifyAdmins(deps, 'files_moved', {
      vars: {
        count: count(gone.moved.length),
        titles: few(gone.moved.map((m) => named(ownerOf(db, m.to)))),
        files: few(gone.moved.map((m) => `${path.basename(m.from.path)} → ${path.relative(path.dirname(m.from.path), m.to.path)}`), 3),
      },
      link: gone.moved.length === 1 ? ownerOf(db, gone.moved[0]!.to).href : null,
    });
  }
}

/** Everything on the missing list, newest first. */
export function listMissing(db: Db): MissingFileView[] {
  settleFound(db);
  return db
    .select()
    .from(missingFiles)
    .all()
    .sort((a, b) => b.missingSince - a.missingSince || a.path.localeCompare(b.path))
    .map((f) => {
      const o = ownerOf(db, f);
      return {
        id: f.id,
        kind: f.movieId !== null ? 'movie' : 'episode',
        title: o.title,
        detail: o.detail,
        href: o.href,
        posterPath: o.posterPath,
        path: f.path,
        name: path.basename(f.path),
        sizeBytes: f.size,
        resolution: f.resolution,
        missingSince: f.missingSince,
      };
    });
}

function find(db: Db, id: number): MissingFile {
  const row = db.select().from(missingFiles).where(eq(missingFiles.id, id)).get();
  if (!row) throw new HttpError(404, 'no_such_missing_file', 'That file isn’t on the missing list any more. It may have come back by itself.');
  return row;
}

/**
 * Takes a file off the missing list so Marquee can look for it again: every
 * missing file of that movie, or just this file's episodes of a show.
 */
export function takeOffList(db: Db, id: number): MissingFile {
  const row = find(db, id);
  if (row.movieId !== null) db.delete(missingFiles).where(eq(missingFiles.movieId, row.movieId)).run();
  else db.delete(missingFiles).where(eq(missingFiles.id, row.id)).run();
  return row;
}

/** "Let it go": off the list, and no longer wanted, so Marquee never brings it back by itself. */
export function letGo(db: Db, id: number): string {
  const row = takeOffList(db, id);
  const o = ownerOf(db, row);
  if (row.movieId !== null) {
    db.update(movies).set({ monitored: false }).where(eq(movies.id, row.movieId)).run();
  } else if (row.seriesId !== null && row.season !== null) {
    const eps = epList(row.episodes);
    if (eps.length) db.update(episodes).set({ monitored: false }).where(and(eq(episodes.seriesId, row.seriesId), eq(episodes.season, row.season), inArray(episodes.episode, eps))).run();
  }
  return `Let ${named(o)} go. Marquee won’t look for it unless you ask.`;
}

/** Clears the missing list for titles someone asked Marquee to look for by hand. */
export function forgetMissingFor(db: Db, kind: 'movie' | 'series', ids: number[]): void {
  if (!ids.length) return;
  db.delete(missingFiles).where(inArray(kind === 'movie' ? missingFiles.movieId : missingFiles.seriesId, ids)).run();
}

/** Movies with a file on the missing list: automatic searches leave them alone. */
export function heldMovieIds(db: Db): number[] {
  return db
    .selectDistinct({ id: missingFiles.movieId })
    .from(missingFiles)
    .all()
    .map((r) => r.id)
    .filter((id): id is number => id !== null);
}

/** Episodes with a file on the missing list, as "series:season:episode". */
export function heldEpisodeKeys(db: Db, seriesIds?: number[]): string[] {
  if (seriesIds && !seriesIds.length) return [];
  const rows = db
    .select({ s: missingFiles.seriesId, season: missingFiles.season, eps: missingFiles.episodes })
    .from(missingFiles)
    .where(seriesIds ? inArray(missingFiles.seriesId, seriesIds) : undefined)
    .all();
  return rows.filter((r) => r.s !== null && r.season !== null).flatMap((r) => epList(r.eps).map((e) => `${r.s}:${r.season}:${e}`));
}

export { epList, ownerOf };
