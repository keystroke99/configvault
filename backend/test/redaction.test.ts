import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import pino from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { collectSensitivePaths, isSensitiveKey, REDACTED, redactConfig } from '../src/redact';
import { createTestContext, registerApplication, saveSnapshot, type TestContext } from './helpers';

describe('sensitive value redaction', () => {
  let context: TestContext;

  afterEach(async () => {
    await context?.close();
  });

  it('recognizes sensitive key names without over-matching', () => {
    for (const key of ['password', 'DB_PASSWORD', 'apiKey', 'client-secret', 'authToken', 'credentials', 'connectionString']) {
      expect(isSensitiveKey(key), key).toBe(true);
    }
    for (const key of ['host', 'port', 'author', 'owner', 'logging', 'features']) {
      expect(isSensitiveKey(key), key).toBe(false);
    }
  });

  it('masks nested sensitive keys and sensitive-looking values', () => {
    const result = redactConfig({
      database: { host: 'db.local', password: 'example-hunter2' },
      services: [{ name: 'billing', apiKey: 'sk-example-billing-placeholder' }],
      notes: 'sk-example-value-placeholder',
    });

    expect(result).toEqual({
      database: { host: 'db.local', password: REDACTED },
      services: [{ name: 'billing', apiKey: REDACTED }],
      notes: REDACTED,
    });
    expect(collectSensitivePaths({ database: { host: 'x', password: 'example-y' }, auth: { token: 'example-z' } })).toEqual([
      'auth',
      'database.password',
    ]);
  });

  it('never persists or returns real secret values', async () => {
    context = await createTestContext();
    const application = await registerApplication(context.app);
    const password = 'example-secret-hunter2';
    const apiKey = 'sk-example-integration-placeholder';

    const created = await saveSnapshot(context.app, application.id, 'dev', {
      database: { host: 'db.local', password },
      auth: { token: apiKey },
      apiKey,
      logging: { level: 'info' },
    });

    expect(created.config).toEqual({
      database: { host: 'db.local', password: REDACTED },
      auth: REDACTED,
      apiKey: REDACTED,
      logging: { level: 'info' },
    });

    const rawFile = await readFile(path.join(context.dir, 'configurations.jsonl'), 'utf8');
    expect(rawFile).not.toContain(password);
    expect(rawFile).not.toContain(apiKey);
    expect(rawFile).toContain(REDACTED);

    const detail = await context.app.inject({ method: 'GET', url: `/api/configurations/${created.id}` });
    expect(detail.body).not.toContain(password);
    expect(detail.body).not.toContain(apiKey);
  });

  it('does not leak different secrets through comparison', async () => {
    context = await createTestContext();
    const application = await registerApplication(context.app);
    const from = await saveSnapshot(context.app, application.id, 'dev', { password: 'example-dev-secret-value' });
    const to = await saveSnapshot(context.app, application.id, 'stage', { password: 'example-stage-secret-value' });

    const response = await context.app.inject({
      method: 'POST',
      url: '/api/configurations/compare',
      payload: { fromId: from.id, toId: to.id },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().summary).toMatchObject({ modified: 0, unchanged: 1 });
    expect(response.body).not.toContain('example-dev-secret-value');
    expect(response.body).not.toContain('example-stage-secret-value');
  });

  it('keeps secret values out of application logs', async () => {
    context = await createTestContext();
    const captured: string[] = [];
    const stream = new PassThrough();
    stream.on('data', (chunk: Buffer) => captured.push(chunk.toString()));
    const logger = pino({ level: 'info' }, stream);
    const app = await createApp({ store: context.store, logger, serveStatic: false });

    const application = await registerApplication(app, 'logging-test');
    const secret = 'example-log-secret-abc123';
    await app.inject({
      method: 'POST',
      url: '/api/configurations',
      payload: { applicationId: application.id, environment: 'dev', config: { password: secret } },
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(captured.join('')).not.toContain(secret);
    expect(captured.join('')).toContain('configuration snapshot stored');
    await app.close();
  });
});
