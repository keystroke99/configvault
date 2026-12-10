import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { ComparePage } from './components/ComparePage';
import { Dashboard } from './components/Dashboard';
import { SnapshotDetail } from './components/SnapshotDetail';
import { Card, ErrorState, LoadingState } from './components/ui';
import type { Application, ConfigurationSnapshot, Stats } from './types';

type Route =
  | { name: 'dashboard' }
  | { name: 'detail'; id: string }
  | { name: 'compare'; from?: string; to?: string };

function parseHash(): Route {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path, query] = raw.split('?');
  const params = new URLSearchParams(query ?? '');
  if (path.startsWith('/snapshots/')) {
    return { name: 'detail', id: decodeURIComponent(path.slice('/snapshots/'.length)) };
  }
  if (path === '/compare') {
    return {
      name: 'compare',
      from: params.get('from') ?? undefined,
      to: params.get('to') ?? undefined,
    };
  }
  return { name: 'dashboard' };
}

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parseHash);
  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  return route;
}

export default function App() {
  const route = useRoute();
  const [applications, setApplications] = useState<Application[]>([]);
  const [snapshots, setSnapshots] = useState<ConfigurationSnapshot[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [apps, snapshots, stats] = await Promise.all([
        api.applications(),
        api.snapshots(),
        api.stats(),
      ]);
      setApplications(apps);
      setSnapshots(snapshots);
      setStats(stats);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const navigate = useCallback((hash: string) => {
    window.location.hash = hash;
  }, []);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button type="button" className="brand" onClick={() => navigate('#/')}>
          <span className="brand-mark">CV</span>
          <span className="brand-name">CONFIGVAULT</span>
          <span className="version">v0.1.0</span>
        </button>
        <nav className="nav" aria-label="Main navigation">
          <button
            type="button"
            className={route.name === 'dashboard' ? 'nav-link active' : 'nav-link'}
            onClick={() => navigate('#/')}
          >
            Dashboard
          </button>
          <button
            type="button"
            className={route.name === 'compare' ? 'nav-link active' : 'nav-link'}
            onClick={() => navigate('#/compare')}
          >
            Compare
          </button>
        </nav>
        <div className="api-status">
          <span className={error ? 'status-dot offline' : 'status-dot'} />
          {error ? 'API unavailable' : 'Local API'}
        </div>
      </header>

      <main className="main">
        {loading ? (
          <Card><LoadingState label="Loading workspace…" /></Card>
        ) : error && snapshots.length === 0 && applications.length === 0 ? (
          <Card><ErrorState message={error} onRetry={() => void load()} /></Card>
        ) : (
          <>
            {error && (
              <div className="global-error" role="alert">
                {error}{' '}
                <button type="button" className="link-button" onClick={() => void load()}>
                  Retry
                </button>
              </div>
            )}
            {route.name === 'dashboard' && (
              <Dashboard
                apps={applications}
                snapshots={snapshots}
                stats={stats}
                onRefresh={load}
                navigate={navigate}
              />
            )}
            {route.name === 'detail' && (
              <SnapshotDetail
                snapshot={snapshots.find((item) => item.id === route.id)}
                application={applications.find(
                  (item) => item.id === snapshots.find((snapshot) => snapshot.id === route.id)?.applicationId,
                )}
                navigate={navigate}
              />
            )}
            {route.name === 'compare' && (
              <ComparePage
                snapshots={snapshots}
                applications={applications}
                fromId={route.from}
                toId={route.to}
                navigate={navigate}
              />
            )}
          </>
        )}
      </main>

      <footer className="footer">
        CONFIGVAULT · local-first configuration snapshots · synthetic data only
      </footer>
    </div>
  );
}
