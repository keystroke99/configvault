import { rm } from 'node:fs/promises';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { JsonlFileStore } from '../src/storage/JsonlFileStore';
import { createTestContext, registerApplication, saveSnapshot } from './helpers';

describe('persistence across restarts', () => {
  it('reloads applications and snapshots from JSONL files', async () => {
    const first = await createTestContext();
    const application = await registerApplication(first.app, 'orders-api');
    const dev = await saveSnapshot(first.app, application.id, 'development', {
      db: { host: 'local', port: 5432 },
    });
    const stage = await saveSnapshot(first.app, application.id, 'staging', {
      db: { host: 'staging', port: 5432 },
    });
    await first.app.close();

    // Simulate a process restart: fresh store and fresh Fastify app, same data directory.
    const logger = pino({ level: 'silent' });
    const store = new JsonlFileStore(first.dir, logger);
    await store.init();
    const app = await createApp({ store, logger, serveStatic: false });

    try {
      const applications = await app.inject({ method: 'GET', url: '/api/applications' });
      expect(applications.json()).toHaveLength(1);

      const snapshots = await app.inject({ method: 'GET', url: '/api/configurations' });
      expect(snapshots.json()).toHaveLength(2);

      const detail = await app.inject({ method: 'GET', url: `/api/configurations/${dev.id}` });
      expect(detail.statusCode).toBe(200);
      expect(detail.json()).toMatchObject({ id: dev.id, environment: 'development', keyCount: 2 });

      const comparison = await app.inject({
        method: 'POST',
        url: '/api/configurations/compare',
        payload: { fromId: dev.id, toId: stage.id },
      });
      expect(comparison.statusCode).toBe(200);
      expect(comparison.json().summary.modified).toBe(1);

      const stats = await app.inject({ method: 'GET', url: '/api/stats' });
      expect(stats.json()).toMatchObject({ applications: 1, snapshots: 2, environments: 2 });
    } finally {
      await app.close();
      await rm(first.dir, { recursive: true, force: true });
    }
  });
});
