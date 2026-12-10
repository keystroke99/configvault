import type { ConfigurationData } from './models';

export const REDACTED = '[REDACTED]';

/**
 * Keys whose values are treated as sensitive. Keys are normalized (lowercased,
 * punctuation removed) before matching, so apiKey, API_KEY and api-key all match.
 */
const SENSITIVE_KEY_PATTERNS = [
  /password$/,
  /passwd$/,
  /pwd$/,
  /passphrase$/,
  /secret/,
  /token/,
  /apikey/,
  /accesskey/,
  /privatekey/,
  /credential/,
  /authorization/,
  /cookie/,
  /bearer/,
  /sessionid/,
  /connectionstring/,
  /databaseurl/,
  /^dsn$/,
  /^auth$/,
  /authkey/,
];

/** Well-known secret value shapes. These are heuristics, not a security boundary. */
const SENSITIVE_VALUE_PATTERNS = [
  /^sk-[A-Za-z0-9_-]{8,}$/i,
  /^AKIA[0-9A-Z]{16}$/,
  /^gh[pousr]_[A-Za-z0-9_]{20,}$/,
  /^xox[baprs]-[A-Za-z0-9-]{10,}$/,
  /^eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}$/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

export function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(normalized));
}

function isSensitiveValue(value: unknown): boolean {
  return typeof value === 'string' && SENSITIVE_VALUE_PATTERNS.some((pattern) => pattern.test(value));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function joinPath(parent: string, key: string): string {
  return parent ? `${parent}.${key}` : key;
}

/**
 * Produces a copy of the configuration with sensitive values masked.
 * Called before persistence and before any data leaves the API, so real secret
 * values are never written to disk, logged or shown in the UI.
 */
export function redactConfig(config: ConfigurationData): ConfigurationData {
  return redactObject(config, '') as ConfigurationData;
}

function redactObject(value: Record<string, unknown>, parentPath: string): Record<string, unknown> {
  const result: Record<string, unknown> = Object.create(null);
  for (const [key, child] of Object.entries(value)) {
    if (isSensitiveKey(key)) {
      result[key] = REDACTED;
    } else {
      result[key] = redactValue(child, joinPath(parentPath, key));
    }
  }
  return result;
}

function redactValue(value: unknown, currentPath: string): unknown {
  if (isSensitiveValue(value)) return REDACTED;
  if (Array.isArray(value)) return value.map((item) => redactValue(item, currentPath));
  if (isObject(value)) return redactObject(value, currentPath);
  return value;
}

/** Returns only the paths that were redacted — safe to log (no values). */
export function collectSensitivePaths(config: ConfigurationData): string[] {
  const paths: string[] = [];

  const walk = (value: unknown, parentPath: string) => {
    if (Array.isArray(value)) {
      value.forEach((item) => walk(item, parentPath));
      return;
    }
    if (!isObject(value)) return;
    for (const [key, child] of Object.entries(value)) {
      const path = joinPath(parentPath, key);
      if (isSensitiveKey(key) || isSensitiveValue(child)) {
        paths.push(path);
      } else {
        walk(child, path);
      }
    }
  };

  walk(config, '');
  return paths.sort();
}

/** Pino redact paths, applied as a second layer of protection on log objects. */
export const pinoRedactPaths = [
  'req.body.config',
  'req.body.description',
  'config',
  'password',
  'passwd',
  'pwd',
  'secret',
  'token',
  'apiKey',
  'api_key',
  'accessKey',
  'privateKey',
  'credentials',
  'authorization',
];
