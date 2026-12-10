export interface Application {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
}

export type ConfigValue =
  | string
  | number
  | boolean
  | null
  | ConfigValue[]
  | { [key: string]: ConfigValue };

export interface ConfigurationSnapshot {
  id: string;
  applicationId: string;
  environment: string;
  config: Record<string, ConfigValue>;
  createdAt: string;
  keyCount: number;
}

export type ChangeType = 'added' | 'removed' | 'modified';

export interface KeyDifference {
  key: string;
  type: ChangeType;
  from?: ConfigValue;
  to?: ConfigValue;
}

export interface ComparisonResult {
  from: { id: string; applicationId: string; environment: string; createdAt: string };
  to: { id: string; applicationId: string; environment: string; createdAt: string };
  summary: {
    added: number;
    removed: number;
    modified: number;
    unchanged: number;
    totalKeys: number;
  };
  changes: KeyDifference[];
}

export interface Stats {
  applications: number;
  snapshots: number;
  environments: number;
  trackedKeys: number;
  lastSnapshotAt: string | null;
}

export interface Health {
  status: string;
  service: string;
  version: string;
  uptimeSeconds: number;
}
