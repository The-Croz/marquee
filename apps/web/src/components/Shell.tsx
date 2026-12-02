import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { LogoMark } from './Logo';
import type { Role, SessionUser } from '@marquee/shared';
import { api, queryClient } from '../api';
import { useQuery } from '@tanstack/react-query';
import { Bell } from './Bell';
import { Icon, type IconName } from './Icon';
import { Avatar, cx } from './ui';
import { Menu, MenuDivider, ToastProvider, menuItemClass } from './Overlay';
import { CommandBar, commandKeyHint, type Destination } from './CommandBar';
import { settingsGroups } from '../pages/Settings';

/**
 * The frame around every screen. Desktop: a sidebar in three groups. Phones: a
 * top bar (wordmark, bell, avatar) and a bottom tab bar of five; everything
 * else lives in the avatar's menu.
 */

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  /** Other paths that light this item up (Library covers the title pages under /movies and /shows). */
  also?: string[];
  roles?: Role[];
}

const ALL: Role[] = ['admin', 'member', 'kid'];

const GROUPS: { label: string | null; items: NavItem[] }[] = [
  {
    label: null,
    items: [
      { to: '/', label: 'Home', icon: 'home' },
      { to: '/discover', label: 'Discover', icon: 'discover' },
      { to: '/library', label: 'Library', icon: 'movies', also: ['/movies', '/shows'] },
    ],
  },
  {
    label: 'Activity',
    items: [
      { to: '/requests', label: 'Requests', icon: 'requests' },
      { to: '/downloads', label: 'Downloads', icon: 'downloads', roles: ['admin', 'member'] },
      { to: '/activity', label: 'Watching', icon: 'activity', roles: ['admin'] },
      { to: '/calendar', label: 'Calendar', icon: 'calendar' },
    ],
  },
  {
    label: 'Manage',
    items: [
      { to: '/library/care', label: 'Library care', icon: 'care', roles: ['admin'] },
      { to: '/settings', label: 'Settings', icon: 'settings', roles: ['admin'] },
    ],
  },
];

/** The phone's bottom bar: at most five. */
const TABS: Record<Role, string[]> = {
  admin: ['/', '/discover', '/library', '/requests', '/downloads'],
  member: ['/', '/discover', '/library', '/requests', '/downloads'],
  kid: ['/', '/discover', '/library', '/requests'],
};

/** Extra words the command bar matches, for people who know the older apps. */
const KEYWORDS: Record<string, string> = {
  '/settings/sources': 'prowlarr sites trackers jackett',
  '/settings/downloader': 'qbittorrent torrents seeding',
  '/settings/quality': 'profiles trash 4k hdr 1080p',
  '/settings/services': 'plex jellyfin tmdb radarr sonarr',
  '/settings/automation': 'search wanted rss',
  '/settings/users': 'people family kids',
};

/** Extra words for pages in the main nav. */
const PAGE_KEYWORDS: Record<string, string> = {
  '/calendar': 'episodes airing schedule movies releases',
  '/library/care': 'needs a match unmatched import rename clean up duplicates left out not watched scan',
};

const allowed = (n: NavItem, role: Role) => (n.roles ?? ALL).includes(role);

/** Library care's own pages live under /library but belong to it, not to Library. */
const CARE_PAGES = ['/library/care', '/library/unmatched', '/library/import', '/library/unwatched', '/library/left-out', '/library/clean-up'];

function useActive() {
  const { pathname } = useLocation();
  return (n: NavItem) => {
    if (n.to === '/') return pathname === '/';
    const care = CARE_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
    if (n.to === '/library/care') return care;
    if (n.to === '/library' && care) return false;
    return [n.to, ...(n.also ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
  };
}

export function Shell({ user }: { user: SessionUser; version?: string }) {
  const { data: summary } = useQuery({ queryKey: ['requests', 'summary'], queryFn: () => api<{ pending: number }>('/requests/summary'), refetchInterval: 30_000, enabled: user.role === 'admin' });
  const pending = summary?.pending ?? 0;
  // Downloads on their way: the menu lights up with a count when one starts.
  const { data: dl } = useQuery({ queryKey: ['downloads', 'summary'], queryFn: () => api<{ active: number }>('/downloads/summary'), refetchInterval: 15_000, enabled: user.role !== 'kid' });
  const active = dl?.active ?? 0;
  // Streams playing now: the Watching entry lights up with a count, the way Downloads does.
  const { data: nowPlaying } = useQuery({ queryKey: ['activity', 'count'], queryFn: () => api<{ playing: number }>('/activity/count'), refetchInterval: 15_000, enabled: user.role === 'admin' });
  const playing = nowPlaying?.playing ?? 0;
  // Folders needing a match: Library care shows how many.
  const { data: unmatched } = useQuery({ queryKey: ['unmatched'], queryFn: () => api<{ items: unknown[] }>('/library/unmatched'), refetchInterval: 120_000, enabled: user.role === 'admin' });
  const needMatch = unmatched?.items.length ?? 0;
  const isActive = useActive();
  const items = GROUPS.flatMap((g) => g.items).filter((n) => allowed(n, user.role));
  const tabs = TABS[user.role].map((to) => items.find((n) => n.to === to)).filter((n): n is NavItem => !!n);

  const [commandOpen, setCommandOpen] = useState(false);
  const destinations: Destination[] = [
    ...items.map((n) => ({ to: n.to, label: n.label, group: 'Page', keywords: PAGE_KEYWORDS[n.to] })),
    ...(user.role === 'admin'
      ? [
          { to: '/downloads/history', label: 'Download history', group: 'Page', keywords: 'sent imported upgraded replaced removed failed log' },
          { to: '/downloads/never-pick', label: 'Never pick', group: 'Page', keywords: 'turned down copies fakes' },
          { to: '/library/clean-up', label: 'Clean up', group: 'Page', keywords: 'duplicates two copies recycle bin set aside replaced delete orphaned leftover downloads space' },
        ]
      : [{ to: '/history', label: 'My history', group: 'Page' }]),
    ...settingsGroups(user.role)
      .flatMap((g) => g.items)
      .map((i) => ({ to: i.to, label: i.label, group: 'Settings', keywords: `${i.blurb} ${KEYWORDS[i.to] ?? ''}` })),
  ];

  const badge = (n: NavItem) =>
    n.to === '/requests' && pending > 0 ? (
      <span aria-label={`${pending} waiting`} className="rounded-full bg-amber px-1.5 text-caption font-bold text-amber-ink">
        {pending}
      </span>
    ) : n.to === '/downloads' && active > 0 ? (
      <span aria-label={`${active} on the way`} className="rounded-full bg-blue px-1.5 text-caption font-bold text-blue-ink">
        {active}
      </span>
    ) : n.to === '/library/care' && needMatch > 0 ? (
      <span aria-label={`${needMatch} ${needMatch === 1 ? 'folder needs' : 'folders need'} a match`} className="rounded-full bg-warn px-1.5 text-caption font-bold text-warn-ink">
        {needMatch}
      </span>
    ) : n.to === '/activity' && playing > 0 ? (
      <span aria-label={`${playing} ${playing === 1 ? 'stream' : 'streams'} playing`} className="rounded-full bg-teal px-1.5 text-caption font-bold text-teal-ink">
        {playing}
      </span>
    ) : null;

  return (
    <ToastProvider>
    <div className="flex min-h-screen flex-col bg-ink md:flex-row md:items-start">
      {/* Desktop sidebar */}
      <nav aria-label="Main" className="sticky top-0 z-30 hidden h-screen w-[232px] flex-none flex-col px-3 py-6 md:flex">
        <div className="flex items-center gap-2.5 px-3 pb-6">
          <Wordmark />
          <Bell />
        </div>
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="mb-3 flex min-h-11 items-center gap-3 rounded-lg border border-line bg-panel px-3 text-left text-sm text-dim hover:text-text"
        >
          <Icon name="search" />
          <span className="flex-1">Go to…</span>
          <kbd className="font-sans text-caption text-dim">{commandKeyHint}</kbd>
        </button>
        <div className="flex flex-col gap-0.5">
          {GROUPS.map((g) => {
            const shown = g.items.filter((n) => allowed(n, user.role));
            if (!shown.length) return null;
            return (
              <div key={g.label ?? 'main'} className="flex flex-col gap-0.5">
                {g.label && <div className="px-3 pt-5 pb-1.5 text-caption font-semibold tracking-[0.14em] text-dim uppercase">{g.label}</div>}
                {shown.map((n) => (
                  <Link
                    key={n.to}
                    to={n.to}
                    aria-current={isActive(n) ? 'page' : undefined}
                    className={cx(
                      'flex min-h-11 items-center gap-3 rounded-lg px-3 text-body no-underline',
                      isActive(n) ? 'bg-raised font-semibold text-text hover:text-text' : 'text-muted hover:bg-panel hover:text-text',
                    )}
                  >
                    <Icon name={n.icon} className={isActive(n) ? 'text-amber' : undefined} />
                    <span className="flex-1">{n.label}</span>
                    {badge(n)}
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
        <div className="mt-auto border-t border-line pt-3">
          <AccountMenu user={user} placement="up" />
        </div>
      </nav>

      {/* Phone top bar */}
      <header className="sticky top-0 z-20 flex items-center gap-1 border-b border-line bg-ink/90 px-4 py-2 backdrop-blur md:hidden">
        <Wordmark />
        <Bell />
        <AccountMenu user={user} placement="down" compact />
      </header>

      <main className="box-border flex min-w-0 flex-1 flex-col gap-8 px-4 pt-5 pb-28 sm:px-10 md:pt-8 md:pb-16">
        <Outlet />
      </main>

      {/* Phone tab bar */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            aria-current={isActive(n) ? 'page' : undefined}
            className={cx('relative flex min-h-14 flex-col items-center justify-center gap-1 text-caption no-underline', isActive(n) ? 'font-semibold text-amber hover:text-amber' : 'text-dim hover:text-text')}
          >
            <Icon name={n.icon} />
            {n.label}
            {n.to === '/' && playing > 0 && <TabCount n={playing} tone="bg-teal text-teal-ink" label={`${playing} ${playing === 1 ? 'stream' : 'streams'} playing`} />}
            {n.to === '/requests' && pending > 0 && <TabCount n={pending} tone="bg-amber text-amber-ink" label={`${pending} waiting`} />}
            {n.to === '/downloads' && active > 0 && <TabCount n={active} tone="bg-blue text-blue-ink" label={`${active} on the way`} />}
          </Link>
        ))}
      </nav>
    </div>
    <CommandBar user={user} destinations={destinations} open={commandOpen} onOpenChange={setCommandOpen} />
    </ToastProvider>
  );
}

/** A number on a phone tab. */
function TabCount({ n, tone, label }: { n: number; tone: string; label: string }) {
  return (
    <span className={cx('absolute top-1 left-[calc(50%+4px)] min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-bold', tone)} aria-label={label}>
      {n}
    </span>
  );
}

function Wordmark() {
  return (
    <Link to="/" aria-label="Marquee home" className="flex min-h-11 flex-1 items-center gap-2.5 text-text no-underline hover:text-text">
      <LogoMark className="h-7 w-auto text-amber" />
      <span className="pt-1 font-display text-[30px] leading-none tracking-[0.04em]">Marquee</span>
    </Link>
  );
}

/** The avatar: your name, and a menu with what isn't in the main nav, then Sign out. */
function AccountMenu({ user, placement, compact }: { user: SessionUser; placement: 'up' | 'down'; compact?: boolean }) {
  const navigate = useNavigate();

  async function signOut() {
    await api('/auth/logout', { body: {} });
    queryClient.clear();
    navigate('/login', { replace: true });
  }

  const admin = user.role === 'admin';
  // On phones the menu also holds what the five tabs leave out.
  const links: { to: string; label: string; icon: IconName; phoneOnly?: boolean }[] = admin
    ? [
        { to: '/activity', label: 'Watching', icon: 'activity', phoneOnly: true },
        { to: '/calendar', label: 'Calendar', icon: 'calendar', phoneOnly: true },
        { to: '/library/care', label: 'Library care', icon: 'care', phoneOnly: true },
        { to: '/settings', label: 'Settings', icon: 'settings', phoneOnly: true },
        { to: '/settings/account', label: 'My account', icon: 'user' },
      ]
    : [
        { to: '/history', label: 'My history', icon: 'history' },
        { to: '/calendar', label: 'Calendar', icon: 'calendar', phoneOnly: true },
        { to: '/settings', label: 'Settings', icon: 'settings' },
      ];
  const avatar = <Avatar name={user.displayName} src={user.avatar} />;

  return (
    <Menu
      label={`${user.displayName}: account menu`}
      placement={placement}
      trigger={
        <span className={cx('flex min-w-0 flex-1 items-center gap-3', compact ? 'px-1' : 'px-2 py-1.5')}>
          {avatar}
          {!compact && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{user.displayName}</span>
              <span className="block text-caption text-dim capitalize">{user.role}</span>
            </span>
          )}
        </span>
      }
    >
      {links.map((l) => (
        <Link key={l.to + l.label} role="menuitem" to={l.to} className={cx(menuItemClass, l.phoneOnly && 'md:hidden')}>
          <Icon name={l.icon} className="text-dim" />
          {l.label}
        </Link>
      ))}
      <MenuDivider />
      <button type="button" role="menuitem" onClick={signOut} className={menuItemClass}>
        <Icon name="logout" className="text-dim" />
        Sign out
      </button>
    </Menu>
  );
}
