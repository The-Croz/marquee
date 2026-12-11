import { describe, expect, it } from 'vitest';
import type { BrowsePage, FindResult } from '@marquee/shared';
import { FakeTmdb } from './fakes/tmdb.js';
import { call, makeApp, setupAdmin } from './helpers.js';

async function setup() {
  const t = makeApp({ clients: { tmdb: () => new FakeTmdb() } });
  const admin = await setupAdmin(t.app);
  await call(t.app, 'PUT', '/api/settings/services', { tmdbApiKey: 'good-key' }, admin);
  await call(t.app, 'POST', '/api/users', { username: 'kiddo', displayName: 'Kiddo', role: 'kid', password: 'kiddo password' }, admin);
  const kid = (await call(t.app, 'POST', '/api/auth/login', { username: 'kiddo', password: 'kiddo password' })).cookie!;
  return { ...t, admin, kid };
}

const find = async (t: Awaited<ReturnType<typeof setup>>, q: string, mode = 'all', who = t.admin) => (await call(t.app, 'GET', `/api/discover/find?${new URLSearchParams({ q, mode })}`, undefined, who)).body as FindResult;
const browse = async (t: Awaited<ReturnType<typeof setup>>, params: Record<string, string>, who = t.admin) => call(t.app, 'GET', `/api/discover/browse?${new URLSearchParams(params)}`, undefined, who);

describe('Search by person, studio, network and genre', () => {
  it('finds people with what they’re known for', async () => {
    const t = await setup();
    const r = await find(t, 'actor', 'people');
    expect(r.people).toEqual([{ id: 501, name: 'A. Actor', profilePath: '/actor.jpg', department: 'Acting', knownFor: ['Dune: Part Two', 'Severance'] }]);
    expect(r.studios).toEqual([]);
  });

  it('finds studios from TMDB and networks from the built-in list', async () => {
    const t = await setup();
    const studios = (await find(t, 'legendary', 'studios')).studios;
    expect(studios.map((s) => [s.kind, s.name])).toEqual([['company', 'Legendary Pictures']]);
    const nets = (await find(t, 'apple', 'studios')).studios;
    expect(nets[0]).toMatchObject({ kind: 'network', id: 2552, name: 'Apple TV+' });
  });

  it('“all” mixes people, studios and matching genres; genres alone list every genre', async () => {
    const t = await setup();
    const all = await find(t, 'drama');
    expect(all.genres).toEqual(['Drama']);
    const genres = (await find(t, '', 'genres')).genres;
    expect(genres).toContain('Science Fiction');
    expect(genres).toContain('Sci-Fi & Fantasy');
  });

  it('browses a studio’s movies and shows, a network’s shows, and a genre', async () => {
    const t = await setup();
    const id = (await find(t, 'legendary', 'studios')).studios[0]!.id;
    const studio = (await browse(t, { by: 'company', value: String(id) })).body as BrowsePage;
    expect(studio.heading).toBe('Legendary Pictures');
    expect(studio.cards.map((c) => c.title)).toContain('Dune: Part Two');
    const net = (await browse(t, { by: 'network', value: '2552' })).body as BrowsePage;
    expect(net).toMatchObject({ heading: 'Apple TV+' });
    expect(net.cards.map((c) => [c.kind, c.title])).toEqual([['series', 'Severance']]);
    const genre = (await browse(t, { by: 'genre', value: 'Science Fiction', type: 'movie' })).body as BrowsePage;
    expect(genre.heading).toBe('Science Fiction');
    expect(genre.cards.every((c) => c.kind === 'movie')).toBe(true);
    expect(genre.cards.map((c) => c.title)).toContain('Dune: Part Two');
    expect((await browse(t, { by: 'genre', value: 'Nope' })).status).toBe(404);
  });

  it('keeps kids to kid-safe titles', async () => {
    const t = await setup();
    const net = (await browse(t, { by: 'network', value: '2552' }, t.kid)).body as BrowsePage;
    expect(net.cards).toEqual([]);
  });
});
