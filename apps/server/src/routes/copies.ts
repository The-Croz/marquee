import { Hono } from 'hono';
import { z } from 'zod';
import { streamSSE } from 'hono/streaming';
import type { CopiesResult, LiveSearchStep } from '@marquee/shared';
import { HttpError, requireAdmin, type Ctx, type Env } from '../http.js';
import { copyView as view } from '../releases/view.js';
import type { SearchTarget } from '../downloads/cache.js';
import { searchTitle, type TitleSearch } from '../downloads/search.js';

/**
 * "Find copies": searches every Source for a title and judges each copy
 * against its profile and against the file you already have. Admin only.
 * The judged copies are kept in memory for an hour so one can be sent to
 * qBittorrent (`POST /api/downloads`).
 */
export const movieCopyRoutes = new Hono<Env>();
export const showCopyRoutes = new Hono<Env>();

function result(c: Ctx, r: TitleSearch, started: number): CopiesResult {
  const { now, copies } = c.get('deps');
  return {
    searchId: copies.put(r.search),
    yours: r.yours && { name: r.yours.name, qualityLabel: r.yours.qualityLabel, score: r.yours.score },
    profile: { id: r.profile.id, key: r.profile.key, name: r.profile.name },
    copies: r.search.decisions.map((d, i) => ({ ...view(d), id: String(i), vsYours: r.search.vsYours[i], rank: d.accepted ? r.search.decisions.slice(0, i + 1).filter((x) => x.accepted).length : null })),
    sources: r.sources,
    ms: now() - started,
  };
}

async function run(c: Ctx, target: SearchTarget): Promise<CopiesResult> {
  const { sources, db, now } = c.get('deps');
  const started = now();
  return result(c, await searchTitle({ db, sources, now }, target), started);
}

/** The same search, sent a step at a time as each Source answers, so slow sites don't hide the fast ones. */
function live(c: Ctx, target: SearchTarget) {
  const { sources, db, now } = c.get('deps');
  c.header('X-Accel-Buffering', 'no');
  return streamSSE(c, async (stream) => {
    const started = now();
    const send = (step: LiveSearchStep) => stream.writeSSE({ event: 'progress', data: JSON.stringify(step) }).catch(() => {});
    try {
      const r = await searchTitle({ db, sources, now }, target, { onProgress: (p) => void send({ done: false, pending: p.pending, result: result(c, p, started) }) });
      await send({ done: true, pending: [], result: result(c, r, started) });
    } catch (err) {
      const message = err instanceof HttpError ? err.message : 'The search didn’t finish. Try again in a moment.';
      await stream.writeSSE({ event: 'problem', data: JSON.stringify({ message }) }).catch(() => {});
    }
  });
}

movieCopyRoutes.post('/:id{[0-9]+}/search', async (c) => {
  requireAdmin(c);
  return c.json<CopiesResult>(await run(c, { kind: 'movie', movieId: Number(c.req.param('id')) }));
});

const episodeBody = z.object({ season: z.number().int().min(0).max(500), episode: z.number().int().min(0).max(5000).optional() });

showCopyRoutes.post('/:id{[0-9]+}/search', async (c) => {
  requireAdmin(c);
  const { season, episode } = episodeBody.parse(await c.req.json());
  return c.json<CopiesResult>(await run(c, { kind: 'tv', seriesId: Number(c.req.param('id')), season, episode }));
});

movieCopyRoutes.post('/:id{[0-9]+}/search/live', (c) => {
  requireAdmin(c);
  return live(c, { kind: 'movie', movieId: Number(c.req.param('id')) });
});

showCopyRoutes.post('/:id{[0-9]+}/search/live', async (c) => {
  requireAdmin(c);
  const { season, episode } = episodeBody.parse(await c.req.json());
  return live(c, { kind: 'tv', seriesId: Number(c.req.param('id')), season, episode });
});
