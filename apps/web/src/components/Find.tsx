import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { FindResult, PersonHit, StudioHit } from '@marquee/shared';
import { api, ApiFailure } from '../api';
import { tmdbImage } from './Poster';
import { Notice, cx } from './ui';

/** What a search looks through. Titles are the movie and show search; the rest come from `/discover/find`. */
export const SEARCH_MODES = [
  ['all', 'All'],
  ['titles', 'Titles'],
  ['people', 'People'],
  ['studios', 'Studios & networks'],
  ['genres', 'Genres'],
] as const;
export type SearchMode = (typeof SEARCH_MODES)[number][0];
export const searchMode = (v: string | null): SearchMode => (SEARCH_MODES.some(([m]) => m === v) ? (v as SearchMode) : 'all');

export function ModeChips({ value, onChange }: { value: SearchMode; onChange: (m: SearchMode) => void }) {
  return (
    <div role="group" aria-label="Search for" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {SEARCH_MODES.map(([m, label]) => (
        <button
          key={m}
          type="button"
          aria-pressed={value === m}
          onClick={() => onChange(m)}
          className={cx('h-11 flex-none rounded-full border px-4 text-sm font-medium whitespace-nowrap', value === m ? 'border-amber bg-amber text-amber-ink' : 'border-line bg-panel text-soft hover:text-text')}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export const studioHref = (s: Pick<StudioHit, 'kind' | 'id'>) => `/discover/studio/${s.kind}/${s.id}`;

function PersonTile({ p }: { p: PersonHit }) {
  const photo = tmdbImage(p.profilePath, 'w185');
  return (
    <Link to={`/discover/person/${p.id}`} className="group flex w-[132px] flex-none flex-col items-center gap-2 text-center text-text no-underline hover:text-text">
      <span className="flex size-[108px] items-center justify-center overflow-hidden rounded-full border border-line bg-raised transition group-hover:ring-2 group-hover:ring-amber">
        {photo ? <img src={photo} alt="" loading="lazy" className="size-full object-cover" /> : <span className="font-display text-title text-muted">{p.name.slice(0, 1)}</span>}
      </span>
      <span className="text-sm font-semibold">{p.name}</span>
      <span className="line-clamp-2 text-xs text-muted">{[p.department === 'Acting' ? 'Actor' : p.department, p.knownFor.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</span>
    </Link>
  );
}

function StudioTile({ s }: { s: StudioHit }) {
  const logo = tmdbImage(s.logoPath, 'w185');
  return (
    <Link to={studioHref(s)} className="group flex w-[180px] flex-none flex-col gap-2 text-text no-underline hover:text-text">
      <span className="flex h-24 items-center justify-center rounded-xl border border-line bg-cream/90 p-4 transition group-hover:ring-2 group-hover:ring-amber">
        {logo ? <img src={logo} alt="" loading="lazy" className="max-h-full max-w-full object-contain" /> : <span className="text-center font-display text-xl leading-none text-ink">{s.name}</span>}
      </span>
      <span className="text-sm font-semibold">{s.name}</span>
      <span className="text-xs text-muted">{s.kind === 'network' ? 'Network · shows' : 'Studio · movies and shows'}</span>
    </Link>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="m-0 text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * People, studios and networks, and genres for a search. In "all" only the
 * sections with something in them show; in a single mode, an empty one says so.
 */
export function FindSections({ q, mode }: { q: string; mode: Exclude<SearchMode, 'titles'> }) {
  const { data, isFetching, error } = useQuery({
    queryKey: ['discover', 'find', mode, q],
    queryFn: () => api<FindResult>(`/discover/find?${new URLSearchParams({ q, mode })}`),
    staleTime: 5 * 60_000,
    placeholderData: (prev) => prev,
    enabled: mode === 'genres' || q.length > 0,
  });
  const single = mode !== 'all';
  if (error) return <Notice tone="error">{error instanceof ApiFailure ? error.message : 'Search didn’t work. Try again.'}</Notice>;
  if (!data) return single && isFetching ? <p className="m-0 text-muted">Searching…</p> : null;
  const showPeople = mode === 'all' || mode === 'people';
  const showStudios = mode === 'all' || mode === 'studios';
  const showGenres = mode === 'all' || mode === 'genres';
  return (
    <div className={cx('flex flex-col gap-8 transition-opacity', isFetching && 'opacity-60')}>
      {showPeople && (data.people.length > 0 || single) && (
        <Section id="find-people" title="People">
          {data.people.length === 0 ? (
            <p className="m-0 text-muted">No one by that name. Try their full name.</p>
          ) : (
            <div className={cx('flex gap-4', single ? 'flex-wrap' : '-mx-4 overflow-x-auto px-4 pb-2 sm:-mx-10 sm:px-10')}>
              {data.people.map((p) => (
                <PersonTile key={p.id} p={p} />
              ))}
            </div>
          )}
        </Section>
      )}
      {showStudios && (data.studios.length > 0 || single) && (
        <Section id="find-studios" title="Studios & networks">
          {data.studios.length === 0 ? (
            <p className="m-0 text-muted">No studio or network by that name.</p>
          ) : (
            <div className={cx('flex gap-4', single ? 'flex-wrap' : '-mx-4 overflow-x-auto px-4 pb-2 sm:-mx-10 sm:px-10')}>
              {data.studios.map((s) => (
                <StudioTile key={`${s.kind}${s.id}`} s={s} />
              ))}
            </div>
          )}
        </Section>
      )}
      {showGenres && (data.genres.length > 0 || single) && (
        <Section id="find-genres" title="Genres">
          {data.genres.length === 0 ? (
            <p className="m-0 text-muted">No genre by that name.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {data.genres.map((g) => (
                <Link key={g} to={`/discover?${new URLSearchParams({ genre: g })}`} className="inline-flex h-11 items-center rounded-full border border-line-strong bg-panel px-4 text-sm font-medium text-text no-underline hover:bg-raised hover:text-text">
                  {g}
                </Link>
              ))}
            </div>
          )}
        </Section>
      )}
    </div>
  );
}
