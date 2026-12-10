import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import type { Application, ComparisonResult, ConfigurationSnapshot } from '../types';
import { formatDate, formatValue, shortId } from '../utils';
import { Badge, Card, EmptyState, ErrorState, LoadingState, SectionTitle, StatCard } from './ui';

interface ComparePageProps {
  snapshots: ConfigurationSnapshot[];
  applications: Application[];
  fromId?: string;
  toId?: string;
  navigate: (hash: string) => void;
}

function label(snapshot: ConfigurationSnapshot, applications: Application[]): string {
  const app = applications.find((item) => item.id === snapshot.applicationId);
  return `${app?.name ?? snapshot.applicationId} / ${snapshot.environment} (${shortId(snapshot.id)})`;
}

function pickPair(
  snapshots: ConfigurationSnapshot[],
  fromId?: string,
  toId?: string,
): [string, string] {
  const from = fromId && snapshots.some((s) => s.id === fromId) ? fromId : '';
  const to = toId && snapshots.some((s) => s.id === toId) ? toId : '';
  const anchor = snapshots.find((s) => s.id === from) ?? snapshots[snapshots.length - 1];
  const resolvedFrom = from || anchor?.id || '';
  const resolvedTo =
    to ||
    snapshots.find((s) => s.id !== resolvedFrom && s.applicationId === anchor?.applicationId)?.id ||
    '';
  return [resolvedFrom, resolvedTo];
}

export function ComparePage({ snapshots, applications, fromId, toId, navigate }: ComparePageProps) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const [pickedFrom, pickedTo] = pickPair(snapshots, fromId, toId);
    setFrom(pickedFrom);
    setTo(pickedTo);
  }, [snapshots, fromId, toId]);

  useEffect(() => {
    if (!from || !to || from === to) {
      setResult(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .compare(from, to)
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Comparison failed');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [from, to, attempt]);

  const selectable = useMemo(() => [...snapshots].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [snapshots]);

  function updateSelection(nextFrom: string, nextTo: string) {
    const params = new URLSearchParams();
    if (nextFrom) params.set('from', nextFrom);
    if (nextTo) params.set('to', nextTo);
    navigate(`#/compare?${params.toString()}`);
  }

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <button type="button" className="breadcrumb" onClick={() => navigate('#/')}>
            ← Dashboard
          </button>
          <h1>Compare snapshots</h1>
          <p className="muted">Detect added, removed and modified keys between two snapshots.</p>
        </div>
      </div>

      <Card>
        <SectionTitle title="Selection" subtitle="Snapshots must belong to the same application" />
        <div className="compare-controls">
          <label>
            <span>Base snapshot</span>
            <select
              value={from}
              onChange={(event) => updateSelection(event.target.value, to)}
              disabled={selectable.length === 0}
            >
              {selectable.length === 0 && <option value="">No snapshots available</option>}
              {selectable.map((snapshot) => (
                <option key={snapshot.id} value={snapshot.id}>
                  {label(snapshot, applications)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="button button-secondary"
            disabled={!from && !to}
            onClick={() => updateSelection(to, from)}
            title="Swap snapshots"
          >
            ⇄
          </button>
          <label>
            <span>Comparison snapshot</span>
            <select
              value={to}
              onChange={(event) => updateSelection(from, event.target.value)}
              disabled={selectable.length === 0}
            >
              {selectable.length === 0 && <option value="">No snapshots available</option>}
              {selectable.map((snapshot) => (
                <option key={snapshot.id} value={snapshot.id}>
                  {label(snapshot, applications)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Card>

      {selectable.length < 2 ? (
        <Card>
          <EmptyState
            title="Two snapshots are needed"
            description="Save snapshots for two environments of the same application on the dashboard first."
            action={
              <button type="button" className="button button-primary" onClick={() => navigate('#/')}>
                Go to dashboard
              </button>
            }
          />
        </Card>
      ) : loading ? (
        <Card><LoadingState label="Comparing snapshots…" /></Card>
      ) : error ? (
        <Card><ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} /></Card>
      ) : result ? (
        <>
          <div className="stat-grid">
            <StatCard label="Added" value={result.summary.added} hint="new keys" />
            <StatCard label="Removed" value={result.summary.removed} hint="missing keys" />
            <StatCard label="Modified" value={result.summary.modified} hint="value changes" />
            <StatCard label="Unchanged" value={result.summary.unchanged} hint={`of ${result.summary.totalKeys}`} />
          </div>

          <Card>
            <SectionTitle
              title="Key differences"
              subtitle={`${result.summary.added + result.summary.removed + result.summary.modified} of ${result.summary.totalKeys} keys changed`}
            />
            {result.changes.length === 0 ? (
              <EmptyState title="No differences" description="These snapshots contain identical configuration values." />
            ) : (
              <div className="table-wrap">
                <table className="data-table diff-table">
                  <thead>
                    <tr>
                      <th>Key</th>
                      <th>Status</th>
                      <th>Base value</th>
                      <th>Comparison value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.changes.map((change) => (
                      <tr key={`${change.type}-${change.key}`} className={`diff-${change.type}`}>
                        <td className="strong mono">{change.key}</td>
                        <td><Badge tone={change.type}>{change.type}</Badge></td>
                        <td className="mono diff-value">{formatValue(change.from)}</td>
                        <td className="mono diff-value">{formatValue(change.to)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <p className="footnote">
            Compared {formatDate(result.from.createdAt)} ({result.from.environment}) →{' '}
            {formatDate(result.to.createdAt)} ({result.to.environment}).
            Arrays are compared as whole values; redacted keys always appear identical.
          </p>
        </>
      ) : (
        <Card><EmptyState title="Choose two snapshots" description="Select a base and a comparison snapshot above." /></Card>
      )}
    </div>
  );
}
