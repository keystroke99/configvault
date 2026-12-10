import type { Application, ConfigurationSnapshot } from '../types';
import { formatDate } from '../utils';
import { ConfigTree } from './ConfigView';
import { Badge, Card, EmptyState, SectionTitle } from './ui';

interface SnapshotDetailProps {
  snapshot?: ConfigurationSnapshot;
  application?: Application;
  navigate: (hash: string) => void;
}

export function SnapshotDetail({ snapshot, application, navigate }: SnapshotDetailProps) {
  if (!snapshot) {
    return (
      <div className="page">
        <Card>
          <EmptyState
            title="Snapshot not found"
            description="It may have been removed or the link is incorrect."
            action={
              <button type="button" className="button button-primary" onClick={() => navigate('#/')}>
                Back to dashboard
              </button>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <button type="button" className="breadcrumb" onClick={() => navigate('#/')}>
            ← Dashboard
          </button>
          <h1>Snapshot detail</h1>
          <p className="muted">
            {application?.name ?? snapshot.applicationId} <span className="separator">/</span> {snapshot.environment}
          </p>
        </div>
        <button
          type="button"
          className="button button-primary"
          onClick={() => navigate(`#/compare?from=${encodeURIComponent(snapshot.id)}`)}
        >
          Compare this snapshot…
        </button>
      </div>

      <Card>
        <SectionTitle title="Metadata" />
        <dl className="metadata">
          <div><dt>Snapshot ID</dt><dd><code>{snapshot.id}</code></dd></div>
          <div><dt>Application</dt><dd>{application?.name ?? snapshot.applicationId}</dd></div>
          <div><dt>Environment</dt><dd><Badge tone="info">{snapshot.environment}</Badge></dd></div>
          <div><dt>Created</dt><dd>{formatDate(snapshot.createdAt)}</dd></div>
          <div><dt>Leaf keys</dt><dd>{snapshot.keyCount}</dd></div>
        </dl>
      </Card>

      <Card>
        <SectionTitle
          title="Configuration"
          subtitle="Nested keys are flattened to dot paths when compared"
        />
        <ConfigTree config={snapshot.config} />
      </Card>

      <p className="footnote">
        Values that look like secrets are replaced with [REDACTED] before they are stored, so they never appear here.
      </p>
    </div>
  );
}
