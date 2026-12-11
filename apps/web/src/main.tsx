import { UnwatchedPage } from './components/WatchingTools';
import { LibraryCareHubPage } from './pages/LibraryCareHub';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Navigate, RouterProvider, createBrowserRouter, useLocation } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import type { AuthStatus, SessionUser } from '@marquee/shared';
import { queryClient, useAuthStatus } from './api';
import { Shell } from './components/Shell';
import { LoginPage } from './pages/Login';
import { SetupPage } from './pages/Setup';
import { HomePage } from './pages/Home';
import { InstallAppPage } from './pages/InstallApp';
import { AboutPage, AccountPage, ServicesPage, SettingsLayout, UsersPage } from './pages/Settings';
import { SourcesPage } from './pages/Sources';
import { DownloaderPage } from './pages/Downloader';
import { DownloadsPage } from './pages/Downloads';
import { DownloadHistoryPage, NeverPickPage } from './pages/DownloadHistory';
import { ActivityPage } from './pages/Activity';
import { MyHistoryPage, PersonPage } from './pages/Person';
import { CalendarPage } from './pages/Calendar';
import { DiscoverPageView } from './pages/Discover';
import { RequestsPage } from './pages/Requests';
import { WatchSyncPage } from './pages/WatchSync';
import { AutomationPage } from './pages/Automation';
import { CustomizePage, DiscoverSettingsPage, NotificationSettingsLayout, NotificationsPage } from './pages/NotificationSettings';
import { LibraryPage, LibraryRedirect } from './pages/Library';
import { DiscoverTitlePage, MovieDetailPage, ShowDetailPage } from './pages/Title';
import { TmdbPersonPage } from './pages/TmdbPerson';
import { StudioPage } from './pages/Studio';
import { UnmatchedPage } from './pages/Unmatched';
import { MissingFilesPage } from './pages/MissingFiles';
import { ManualImportPage } from './pages/ManualImport';
import { LeftOutPage } from './pages/LeftOut';
import { CleanupPage } from './pages/Cleanup';
import { SearchPage } from './pages/Search';
import { QualityPage } from './pages/Quality';
import { CollectionPage, ListsPage } from './pages/GettingIn';
import { BackupsPage, HealthPage, LogsPage } from './pages/System';
import './styles.css';

/** Sends people to setup or sign-in as needed, then renders the app shell. */
function RequireUser({ render }: { render: (status: AuthStatus & { user: SessionUser }) => React.ReactNode }) {
  const { data, isLoading, error } = useAuthStatus();
  const location = useLocation();
  if (isLoading) return <div className="min-h-screen bg-ink" />;
  if (error || !data) return <p className="p-10 text-warn">Couldn't reach the Marquee server.</p>;
  if (data.setupRequired) return <Navigate to="/setup" replace />;
  if (!data.user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{render(data as AuthStatus & { user: SessionUser })}</>;
}

function AdminOnly({ status, children }: { status: AuthStatus; children: React.ReactNode }) {
  return status.user?.role === 'admin' ? <>{children}</> : <Navigate to="/" replace />;
}

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/setup', element: <SetupPage /> },
  {
    element: <RequireUser render={(s) => <Shell user={s.user} version={s.version} />} />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'discover', element: <DiscoverPageView /> },
      { path: 'discover/person/:id', element: <TmdbPersonPage /> },
      { path: 'discover/studio/:kind/:id', element: <StudioPage /> },
      { path: 'discover/:kind/:id', element: <DiscoverTitlePage /> },
      { path: 'library', element: <RequireUser render={(s) => <LibraryPage key="all" kind="all" user={s.user} />} /> },
      { path: 'library/movies', element: <RequireUser render={(s) => <LibraryPage key="movies" kind="movie" user={s.user} />} /> },
      { path: 'library/shows', element: <RequireUser render={(s) => <LibraryPage key="shows" kind="series" user={s.user} />} /> },
      { path: 'movies', element: <LibraryRedirect to="movies" /> },
      { path: 'movies/:id', element: <MovieDetailPage /> },
      { path: 'shows', element: <LibraryRedirect to="shows" /> },
      { path: 'shows/:id', element: <ShowDetailPage /> },
      { path: 'library/care', element: <RequireUser render={(s) => <AdminOnly status={s}><LibraryCareHubPage /></AdminOnly>} /> },
      { path: 'library/missing', element: <RequireUser render={(s) => <AdminOnly status={s}><MissingFilesPage /></AdminOnly>} /> },
      { path: 'library/unmatched', element: <RequireUser render={(s) => <AdminOnly status={s}><UnmatchedPage /></AdminOnly>} /> },
      { path: 'library/import', element: <RequireUser render={(s) => <AdminOnly status={s}><ManualImportPage /></AdminOnly>} /> },
      { path: 'library/unwatched', element: <RequireUser render={(s) => <AdminOnly status={s}><UnwatchedPage /></AdminOnly>} /> },
      { path: 'library/left-out', element: <RequireUser render={(s) => <AdminOnly status={s}><LeftOutPage /></AdminOnly>} /> },
      { path: 'library/clean-up', element: <RequireUser render={(s) => <AdminOnly status={s}><CleanupPage /></AdminOnly>} /> },
      { path: 'search', element: <RequireUser render={(s) => (s.user.role === 'kid' ? <Navigate to="/" replace /> : <SearchPage user={s.user} />)} /> },
      { path: 'requests', element: <RequireUser render={(s) => <RequestsPage user={s.user} />} /> },
      { path: 'downloads', element: <DownloadsPage /> },
      { path: 'downloads/history', element: <RequireUser render={(s) => <AdminOnly status={s}><DownloadHistoryPage /></AdminOnly>} /> },
      { path: 'downloads/never-pick', element: <RequireUser render={(s) => <AdminOnly status={s}><NeverPickPage /></AdminOnly>} /> },
      { path: 'activity/people/:name', element: <RequireUser render={(s) => <AdminOnly status={s}><PersonPage /></AdminOnly>} /> },
      { path: 'activity', element: <RequireUser render={(s) => <AdminOnly status={s}><ActivityPage /></AdminOnly>} /> },
      { path: 'quality', element: <Navigate to="/settings/quality" replace /> },
      { path: 'calendar', element: <CalendarPage /> },
      { path: 'collections/:id', element: <RequireUser render={(s) => <CollectionPage user={s.user} />} /> },
      { path: 'history', element: <MyHistoryPage /> },
      {
        path: 'settings',
        element: <RequireUser render={(s) => <SettingsLayout status={s} />} />,
        children: [
          { index: true, element: null },
          { path: 'account', element: <AccountPage /> },
          { path: 'iphone', element: <InstallAppPage /> },
          { path: 'about', element: <AboutPage /> },
          { path: 'quality', element: <RequireUser render={(st) => <AdminOnly status={st}><QualityPage /></AdminOnly>} /> },
          { path: 'discover', element: <DiscoverSettingsPage /> },
          {
            path: 'notifications',
            element: <NotificationSettingsLayout />,
            children: [
              { index: true, element: <NotificationsPage /> },
              { path: 'customize', element: <RequireUser render={(s) => <AdminOnly status={s}><CustomizePage /></AdminOnly>} /> },
              // Old addresses.
              { path: 'shared', element: <Navigate to="/settings/notifications" replace /> },
              { path: 'wording', element: <Navigate to="/settings/notifications/customize" replace /> },
            ],
          },
          { path: 'users', element: <UsersPage /> },
          { path: 'services', element: <ServicesPage /> },
          { path: 'sources', element: <SourcesPage /> },
          { path: 'downloader', element: <DownloaderPage /> },
          { path: 'lists', element: <RequireUser render={(st) => <AdminOnly status={st}><ListsPage /></AdminOnly>} /> },
          { path: 'automation', element: <RequireUser render={(st) => <AdminOnly status={st}><AutomationPage /></AdminOnly>} /> },
          { path: 'health', element: <RequireUser render={(st) => <AdminOnly status={st}><HealthPage /></AdminOnly>} /> },
          { path: 'backups', element: <RequireUser render={(st) => <AdminOnly status={st}><BackupsPage /></AdminOnly>} /> },
          { path: 'logs', element: <RequireUser render={(st) => <AdminOnly status={st}><LogsPage /></AdminOnly>} /> },
          { path: 'watched-sync', element: <RequireUser render={(st) => <AdminOnly status={st}><WatchSyncPage /></AdminOnly>} /> },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

