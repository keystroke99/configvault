import { afterEach, describe, expect, it } from 'vitest';
import { createTestContext, registerApplication, saveSnapshot, type TestContext } from './helpers';

describe('configuration snapshots', () => {
  let context: TestContext;

  afterEach(async () => {
    await context?.close();
  });

  it('creates, lists and retrieves a snapshot', async () => {
    context = await createTestContext();
    const application = await registerApplication(context.app);
    const config = { database: { host: 'db.local', port: 5432 }, features: { beta: true } };

    const created = await context.app.inject({
      method: 'POST',
      url: '/api/configurations',
      payload: { applicationId: application.id, environment: 'Development', config },
    });
    expect(created.statusCode).toBe(201);
    const snapshot = created.json();
    expect(snapshot).toMatchObject({ applicationId: application.id, environment: 'development', keyCount: 3 });
    expect(snapshot.config).toEqual(config);

    const list = await context.app.inject({ method: 'GET', url: '/api/configurations' });
    expect(list.json()).toHaveLength(1);

    const detail = await context.app.inject({
      method: 'GET',
      url: `/api/configurations/${snapshot.id}`,
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toEqual(snapshot);
  });

  it('filters snapshots by application and environment', async () => {
    context = await createTestContext();
    const first = await registerApplication(context.app, 'api-one');
    const second = await registerApplication(context.app, 'api-two');
    await saveSnapshot(context.app, first.id, 'development', { a: 1 });
    await saveSnapshot(context.app, first.id, 'staging', { b: 2 });
    await saveSnapshot(context.app, second.id, 'development', { c: 3 });

    const byApp = await context.app.inject({
      method: 'GET',
      url: `/api/configurations?applicationId=${first.id}`,
    });
    expect(byApp.json()).toHaveLength(2);

    const byEnvironment = await context.app.inject({
      method: 'GET',
      url: '/api/configurations?environment=DEVELOPMENT',
    });
    expect(byEnvironment.json()).toHaveLength(2);

    const combined = await context.app.inject({
      method: 'GET',
      url: `/api/configurations?applicationId=${first.id}&environment=staging`,
    });
    expect(combined.json()).toHaveLength(1);
  });

  it('returns 404 for a missing snapshot or unknown application', async () => {
    context = await createTestContext();

    const missing = await context.app.inject({ method: 'GET', url: '/api/configurations/does-not-exist' });
    expect(missing.statusCode).toBe(404);

    const unknownApp = await context.app.inject({
      method: 'POST',
      url: '/api/configurations',
      payload: { applicationId: 'missing-app', environment: 'dev', config: { a: 1 } },
    });
    expect(unknownApp.statusCode).toBe(404);
    expect(unknownApp.json()).toMatchObject({ error: 'NOT_FOUND' });
  });

  it('rejects invalid configurations', async () => {
    context = await createTestContext();
    const application = await registerApplication(context.app);

    const rootArray = await context.app.inject({
      method: 'POST',
      url: '/api/configurations',
      payload: { applicationId: application.id, environment: 'dev', config: [1, 2, 3] },
    });
    expect(rootArray.statusCode).toBe(400);

    const emptyConfig = await context.app.inject({
      method: 'POST',
      url: '/api/configurations',
      payload: { applicationId: application.id, environment: 'dev', config: {} },
    });
    expect(emptyConfig.statusCode).toBe(400);

    const missingEnvironment = await context.app.inject({
      method: 'POST',
      url: '/api/configurations',
      payload: { applicationId: application.id, config: { a: 1 } },
    });
    expect(missingEnvironment.statusCode).toBe(400);
    expect(missingEnvironment.json().details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'environment' })]),
    );
  });

  it('reports statistics from stored data', async () => {
    context = await createTestContext();
    const application = await registerApplication(context.app);
    const statsBefore = await context.app.inject({ method: 'GET', url: '/api/stats' });
    expect(statsBefore.json()).toMatchObject({
      applications: 1,
      snapshots: 0,
      environments: 0,
      trackedKeys: 0,
      lastSnapshotAt: null,
    });

    await saveSnapshot(context.app, application.id, 'development', { api: { host: 'a', port: 1 } });
    await saveSnapshot(context.app, application.id, 'staging', { api: { host: 'b', port: 1 }, flag: true });

    const stats = await context.app.inject({ method: 'GET', url: '/api/stats' });
    expect(stats.json()).toMatchObject({ applications: 1, snapshots: 2, environments: 2, trackedKeys: 3 });
    expect((stats.json() as { lastSnapshotAt: string }).lastSnapshotAt).toBeTruthy();
  });
});
