import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '../api';
import type { Application, ConfigurationSnapshot, Stats } from '../types';
import { EXAMPLE_CONFIG, formatDate, shortId } from '../utils';
import { Badge, Card, EmptyState, InlineNotice, SectionTitle, StatCard } from './ui';

interface DashboardProps {
  apps: Application[];
  snapshots: ConfigurationSnapshot[];
  stats: Stats | null;
  onRefresh: () => Promise<void>;
  navigate: (hash: string) => void;
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : 'Unexpected error');

export function Dashboard({ apps, snapshots, stats, onRefresh, navigate }: DashboardProps) {
  const [appName, setAppName] = useState('');
  const [appDescription, setAppDescription] = useState('');
  const [appBusy, setAppBusy] = useState(false);

  const [applicationId, setApplicationId] = useState('');
  const [environment, setEnvironment] = useState('development');
  const [configText, setConfigText] = useState(EXAMPLE_CONFIG);
  const [snapshotBusy, setSnapshotBusy] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!applicationId && apps.length > 0) setApplicationId(apps[0].id);
  }, [apps, applicationId]);

  const grouped = useMemo(() => {
    return apps
      .map((app) => {
        const environments = new Map<string, ConfigurationSnapshot[]>();
        for (const snapshot of snapshots.filter((item) => item.applicationId === app.id)) {
          const list = environments.get(snapshot.environment) ?? [];
          list.push(snapshot);
          environments.set(snapshot.environment, list);
        }
        return { app, environments: [...environments.entries()] };
      })
      .filter((group) => group.environments.length > 0);
  }, [apps, snapshots]);

  async function handleRegister(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    setAppBusy(true);
    try {
      const created = await api.createApplication({
        name: appName,
        ...(appDescription.trim() ? { description: appDescription.trim() } : {}),
      });
      setAppName('');
      setAppDescription('');
      await onRefresh();
      setNotice(`Application "${created.name}" registered.`);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setAppBusy(false);
    }
  }

  async function handleSaveSnapshot(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    let config: Record<string, unknown>;
    try {
      config = JSON.parse(configText) as Record<string, unknown>;
      if (config === null || typeof config !== 'object' || Array.isArray(config)) {
        throw new Error('Configuration must be a JSON object');
      }
    } catch (error) {
      setFormError(errorMessage(error));
      return;
    }

    setSnapshotBusy(true);
    try {
      const created = await api.createSnapshot({ applicationId, environment, config });
      await onRefresh();
      setNotice(
        `Snapshot saved for ${created.environment} (${created.keyCount} keys). Values that look sensitive were redacted.`,
      );
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setSnapshotBusy(false);
    }
  }

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Local configuration snapshots, grouped by application and environment.</p>
        </div>
      </div>

      <div className="stat-grid">
        <StatCard label="Applications" value={stats?.applications ?? '—'} hint="registered services" />
        <StatCard label="Snapshots" value={stats?.snapshots ?? '—'} hint="stored locally" />
        <StatCard label="Environments" value={stats?.environments ?? '—'} hint="distinct names" />
        <StatCard label="Tracked keys" value={stats?.trackedKeys ?? '—'} hint="unique dot paths" />
      </div>

      {notice && <InlineNotice>{notice}</InlineNotice>}
      {formError && <InlineNotice tone="error">{formError}</InlineNotice>}

      {apps.length === 0 ? (
        <Card>
          <EmptyState
            title="No applications yet"
            description="Register an application below to start collecting configuration snapshots."
          />
        </Card>
      ) : (
        <Card>
          <SectionTitle title="Applications" subtitle="Registered services in this workspace" />
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Registered</th>
                  <th>ID</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((app) => (
                  <tr key={app.id}>
                    <td className="strong">{app.name}</td>
                    <td className="muted">{app.description ?? '—'}</td>
                    <td className="muted">{formatDate(app.createdAt)}</td>
                    <td><code>{shortId(app.id)}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="form-grid">
        <Card>
          <SectionTitle title="Register application" subtitle="Add a service to the workspace" />
          <form onSubmit={handleRegister} className="form">
            <label htmlFor="app-name">Name</label>
            <input
              id="app-name"
              value={appName}
              onChange={(event) => setAppName(event.target.value)}
              placeholder="checkout-api"
              maxLength={100}
              required
            />
            <label htmlFor="app-description">Description (optional)</label>
            <input
              id="app-description"
              value={appDescription}
              onChange={(event) => setAppDescription(event.target.value)}
              placeholder="Handles checkout workflows"
              maxLength={500}
            />
            <button type="submit" className="button button-primary" disabled={appBusy || !appName.trim()}>
              {appBusy ? 'Registering…' : 'Register application'}
            </button>
          </form>
        </Card>

        <Card>
          <SectionTitle title="Save configuration snapshot" subtitle="Synthetic JSON only — secrets are masked" />
          <form onSubmit={handleSaveSnapshot} className="form">
            <label htmlFor="snapshot-app">Application</label>
            <select
              id="snapshot-app"
              value={applicationId}
              onChange={(event) => setApplicationId(event.target.value)}
              required
            >
              {apps.length === 0 && <option value="">Register an application first</option>}
              {apps.map((app) => (
                <option key={app.id} value={app.id}>{app.name}</option>
              ))}
            </select>
            <label htmlFor="snapshot-env">Environment</label>
            <input
              id="snapshot-env"
              value={environment}
              onChange={(event) => setEnvironment(event.target.value)}
              placeholder="development"
              maxLength={64}
              required
            />
            <label htmlFor="snapshot-config">Configuration (JSON object)</label>
            <textarea
              id="snapshot-config"
              className="code-input"
              value={configText}
              onChange={(event) => setConfigText(event.target.value)}
              spellCheck={false}
              rows={10}
              required
            />
            <div className="form-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setConfigText(EXAMPLE_CONFIG)}
              >
                Reset example
              </button>
              <button type="submit" className="button button-primary" disabled={snapshotBusy || !apps.length}>
                {snapshotBusy ? 'Saving…' : 'Save snapshot'}
              </button>
            </div>
          </form>
        </Card>
      </div>

      <Card>
        <SectionTitle title="Configuration snapshots" subtitle="Latest snapshots per application and environment" />
        {snapshots.length === 0 ? (
          <EmptyState
            title="No snapshots saved"
            description="Save a snapshot above, then save another for a different environment to compare them."
          />
        ) : (
          <div className="snapshot-groups">
            {grouped.map(({ app, environments }) => (
              <div className="app-group" key={app.id}>
                <div className="app-group-heading">
                  <span className="strong">{app.name}</span>
                  <Badge tone="neutral">
                    {snapshots.filter((item) => item.applicationId === app.id).length} snapshots
                  </Badge>
                </div>
                {environments.map(([env, items]) => (
                  <div className="environment-group" key={env}>
                    <div className="environment-name">
                      <span className="env-dot" /> {env}
                    </div>
                    {items.map((snapshot) => (
                      <div className="snapshot-row" key={snapshot.id}>
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => navigate(`#/snapshots/${encodeURIComponent(snapshot.id)}`)}
                        >
                          {formatDate(snapshot.createdAt)} · {snapshot.keyCount} keys · {shortId(snapshot.id)}
                        </button>
                        <button
                          type="button"
                          className="button button-small button-secondary"
                          onClick={() =>
                            navigate(`#/compare?from=${encodeURIComponent(snapshot.id)}`)
                          }
                        >
                          Compare…
                        </button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
