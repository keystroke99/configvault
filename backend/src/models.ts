/** Shared domain models for CONFIGVAULT. Configuration data is always a nested JSON object. */
export interface Application {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
}

export type ConfigPrimitive = string | number | boolean | null;
export type ConfigValue = ConfigPrimitive | ConfigValue[] | { [key: string]: ConfigValue };
export type ConfigurationData = { [key: string]: ConfigValue };

export interface ConfigurationSnapshot {
  id: string;
  applicationId: string;
  environment: string;
  config: ConfigurationData;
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

export interface SnapshotRef {
  id: string;
  applicationId: string;
  environment: string;
  createdAt: string;
}

export interface ComparisonResult {
  from: SnapshotRef;
  to: SnapshotRef;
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
