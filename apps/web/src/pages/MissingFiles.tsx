import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { MissingFileView } from '@marquee/shared';
import { api, ApiFailure, queryClient } from '../api';
import { Poster } from '../components/Poster';
import { Button, Card, Notice } from '../components/ui';
import { PageHeader } from '../components/Page';

const GB = 1024 ** 3;
const size = (b: number) => (b >= GB ? `${(b / GB).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1024 ** 2))} MB`);
const since = (t: number) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function MissingCard({ item, onDone }: { item: MissingFileView; onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(what: 'look' | 'let-go') {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ message: string }>(`/library/missing/${item.id}/${what}`, { body: {} });
      onDone(r.message);
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : 'That didn’t work. Try again in a moment.');
      setBusy(false);
    }
  }

  const name = item.detail ? `${item.title} · ${item.detail}` : item.title;
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-4">
        <div className="w-16 flex-none">
          <Poster title={item.title} path={item.posterPath} size="w185" />
        </div>
        <div className="min-w-[220px] flex-1">
          <Link to={item.href} className="text-heading font-semibold text-text no-underline hover:underline">
            {name}
          </Link>
          <div className="mt-1 text-sm break-all text-muted">{item.path}</div>
          <div className="mt-1 text-sm text-soft">
            Missing since {since(item.missingSince)} · {size(item.sizeBytes)}
            {item.resolution ? ` · ${item.resolution}` : ''}
          </div>
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="h-11 px-4 text-sm" disabled={busy} onClick={() => void act('look')}>
          Look for a new copy
        </Button>
        <Button type="button" variant="ghost" className="h-11 px-4 text-sm" disabled={busy} onClick={() => void act('let-go')}>
          Let it go
        </Button>
      </div>
    </Card>
  );
}

/** `/library/missing`: files a scan couldn't find any more, and what to do about each. Admins only. */
export function MissingFilesPage() {
  const { data, error } = useQuery({ queryKey: ['missing-files'], queryFn: () => api<{ items: MissingFileView[] }>('/library/missing') });
  const [message, setMessage] = useState<string | null>(null);
  const done = (msg: string) => {
    setMessage(msg);
    void queryClient.invalidateQueries({ queryKey: ['missing-files'] });
    void queryClient.invalidateQueries({ queryKey: ['library'] });
  };
  return (
    <>
      <PageHeader
        title="Missing files"
        back={{ to: '/library/care', label: 'Library care' }}
        info="Files a library scan couldn’t find any more: deleted, or moved somewhere Marquee doesn’t look. Marquee doesn’t replace them by itself. If one comes back (a disk that wasn’t mounted, say), it drops off this list at the next scan."
      />
      {message && <Notice tone="success">{message}</Notice>}
      {error && <Notice tone="error">Couldn’t load the missing files. Marquee tries again when you come back to this page.</Notice>}
      {data && data.items.length === 0 && <Notice>Nothing is missing. Every file Marquee knows about was there at the last scan.</Notice>}
      {data && data.items.length > 0 && (
        <p className="m-0 max-w-[760px] text-sm text-muted">
          <strong className="text-text">Look for a new copy</strong> searches now and sends the best copy to the downloader. <strong className="text-text">Let it go</strong> takes it off the list and stops wanting it, so
          Marquee won’t bring it back unless you ask.
        </p>
      )}
      <div className="flex max-w-[960px] flex-col gap-4">
        {data?.items.map((i) => (
          <MissingCard key={i.id} item={i} onDone={done} />
        ))}
      </div>
    </>
  );
}
