import type { ChangeType, ConfigValue, ConfigurationData, KeyDifference } from './models';

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Canonical serialization so key order inside objects does not count as a change. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (isObject(value)) {
    const sorted: Record<string, unknown> = Object.create(null);
    for (const key of Object.keys(value).sort()) sorted[key] = sortValue(value[key]);
    return sorted;
  }
  return value;
}

/**
 * Converts a nested configuration into dot-separated leaf keys.
 * Arrays and empty objects are kept as single leaf values.
 */
export function flattenConfig(config: ConfigurationData): Map<string, ConfigValue> {
  const leaves = new Map<string, ConfigValue>();

  const walk = (value: ConfigValue, path: string) => {
    if (isObject(value)) {
      const keys = Object.keys(value);
      if (keys.length === 0) {
        leaves.set(path, value);
        return;
      }
      for (const key of keys) {
        walk(value[key] as ConfigValue, path ? `${path}.${key}` : key);
      }
      return;
    }
    leaves.set(path, value);
  };

  walk(config, '');
  return leaves;
}

export interface CompareSummary {
  added: number;
  removed: number;
  modified: number;
  unchanged: number;
  totalKeys: number;
}

export function compareConfigs(
  base: ConfigurationData,
  target: ConfigurationData,
): { changes: KeyDifference[]; summary: CompareSummary } {
  const before = flattenConfig(base);
  const after = flattenConfig(target);
  const keys = Array.from(new Set([...before.keys(), ...after.keys()])).sort();

  const changes: KeyDifference[] = [];
  const summary: CompareSummary = {
    added: 0,
    removed: 0,
    modified: 0,
    unchanged: 0,
    totalKeys: keys.length,
  };

  for (const key of keys) {
    const hasBefore = before.has(key);
    const hasAfter = after.has(key);

    if (!hasBefore) {
      changes.push({ key, type: 'added' as ChangeType, to: after.get(key) });
      summary.added += 1;
    } else if (!hasAfter) {
      changes.push({ key, type: 'removed' as ChangeType, from: before.get(key) });
      summary.removed += 1;
    } else if (stableStringify(before.get(key)) !== stableStringify(after.get(key))) {
      changes.push({
        key,
        type: 'modified' as ChangeType,
        from: before.get(key),
        to: after.get(key),
      });
      summary.modified += 1;
    } else {
      summary.unchanged += 1;
    }
  }

  return { changes, summary };
}
