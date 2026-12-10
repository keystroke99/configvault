import type { ConfigValue } from './types';

export const REDACTED = '[REDACTED]';

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export function isObject(value: ConfigValue): value is { [key: string]: ConfigValue } {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function formatValue(value: ConfigValue | undefined): string {
  if (value === undefined) return '—';
  if (value === null) return 'null';
  if (typeof value === 'string') return value === REDACTED ? REDACTED : `"${value}"`;
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export const EXAMPLE_CONFIG = `{
  "service": {
    "name": "checkout-api",
    "region": "local"
  },
  "database": {
    "host": "db.local",
    "port": 5432,
    "pool": { "min": 2, "max": 10 },
    "password": "synthetic-example-only"
  },
  "api": {
    "baseUrl": "http://localhost:8080",
    "timeoutMs": 3000,
    "retries": 2
  },
  "features": {
    "newCheckout": true,
    "betaSearch": false
  },
  "logging": {
    "level": "info",
    "format": "json"
  },
  "security": {
    "apiKey": "sk-example-not-a-real-key"
  }
}`;
