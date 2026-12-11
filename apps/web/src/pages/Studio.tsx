import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { BrowsePage, DiscoverPrefs } from '@marquee/shared';
import { api, ApiFailure } from '../api';
import { TitleCard } from '../components/Discover';
import { tmdbImage } from '../components/Poster';
import { Button, Notice } from '../components/ui';
import { Chips, useDocTitle } from '../components/Page';

type Filter = 'all' | 'movie' | 'series';

/** A studio's movies and shows, or a network's shows, most popular first. */
export function StudioPage() {
  const { kind, id } = useParams();
  const navigate = useNavigate();
  const by = kind === 'network' ? 'network' : 'company';
  const [filter, setFilter] = useState<Filter>('all');
  const type = by === 'network' ? 'series' : filter;
  const pages = useInfiniteQuery({
    queryKey: ['discover', 'browse', by, id, type],
    queryFn: ({ pageParam }) => api<BrowsePage>(`/discover/browse?${new URLSearchParams({ by, value: id ?? '', type, page: String(pageParam) })}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.more ? last.page + 1 : undefined),
    staleTime: 5 * 60_000,
  });
  const { data: prefs } = useQuery({ queryKey: ['discover', 'prefs'], queryFn: () => api<DiscoverPrefs>('/discover/prefs') });
  const first = pages.data?.pages[0];
  useDocTitle(first?.heading);
  if (pages.error) return <Notice tone="error">{pages.error instanceof ApiFailure ? pages.error.message : 'Couldn’t load that studio.'}</Notice>;
  if (!first) return <p className="text-muted">Loading…</p>;
  const seen = new Set<string>();
  const cards = pages.data!.pages.flatMap((p) => p.cards).filter((c) => (seen.has(`${c.kind}${c.tmdbId}`) ? false : (seen.add(`${c.kind}${c.tmdbId}`), true)));
  const logo = tmdbImage(first.logoPath, 'w500');

  return (
    <>
      <button type="button" onClick={() => navigate(-1)} className="-mt-2 flex min-h-11 items-center self-start text-sm text-muted hover:text-text">
        ← Back
      </button>
      <section className="flex flex-wrap items-center gap-6">
        {logo && (
          <span className="flex h-24 w-48 flex-none items-center justify-center rounded-2xl bg-cream/90 p-4">
            <img src={logo} alt="" className="max-h-full max-w-full object-contain" />
          </span>
        )}
        <div className="flex flex-col gap-1">
          <span className="text-sm text-soft">{by === 'network' ? 'Network' : 'Studio'}</span>
          <h1 className="m-0 font-display text-display leading-[0.95] font-normal sm:text-display-lg">{first.heading}</h1>
        </div>
      </section>
      {by === 'company' && (
        <Chips<Filter>
          label="Show"
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'all', label: 'All' },
            { value: 'movie', label: 'Movies' },
            { value: 'series', label: 'Shows' },
          ]}
        />
      )}
      {cards.length === 0 && <Notice>Nothing to show for {first.heading} yet.</Notice>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-[18px] gap-y-6">
        {cards.map((c) => (
          <TitleCard key={`${c.kind}${c.tmdbId}`} card={c} trailers={prefs?.trailers ?? true} className="w-auto" />
        ))}
      </div>
      {pages.hasNextPage && (
        <Button type="button" variant="ghost" className="self-center" disabled={pages.isFetchingNextPage} onClick={() => void pages.fetchNextPage()}>
          {pages.isFetchingNextPage ? 'Loading…' : 'Show more'}
        </Button>
      )}
    </>
  );
}
