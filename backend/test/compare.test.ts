import { afterEach, describe, expect, it } from 'vitest';
import { compareConfigs, flattenConfig } from '../src/compare';
import { createTestContext, registerApplication, saveSnapshot, type TestContext } from './helpers';

const baseConfig = {
  database: { host: 'db-dev', port: 5432, name: 'orders', pool: { min: 2, max: 10 } },
  features: { newCheckout: true, oldCheckout: false },
  api: { retries: 2, timeoutMs: 3000 },
  same: { key: 'value' },
};

const targetConfig = {
  database: { host: 'db-staging', port: 5432, name: 'orders', pool: { min: 2, max: 20 }, ssl: true },
  features: { newCheckout: false },
  api: { retries: 3, timeoutMs: 3000 },
  same: { key: 'value' },
  added: { flag: true },
};

describe('configuration comparison', () => {
  let context: TestContext;

  afterEach(async () => {
    await context?.close();
  });

  const compareIds = async (fromId: string, toId: string) =>
    context.app.inject({
      method: 'POST',
      url: '/api/configurations/compare',
      payload: { fromId, toId },
    });

  it('detects added, removed, modified and unchanged nested keys', async () => {
    context = await createTestContext();
    const application = await registerApplication(context.app);
    const from = await saveSnapshot(context.app, application.id, 'development', baseConfig);
    const to = await saveSnapshot(context.app, application.id, 'staging', targetConfig);

    const response = await compareIds(from.id, to.id);
    expect(response.statusCode).toBe(200);
    const result = response.json();

    expect(result.summary).toEqual({
      added: 2,
      removed: 1,
      modified: 4,
      unchanged: 5,
      totalKeys: 12,
    });
    expect(result.from).toMatchObject({ id: from.id, environment: 'development' });
    expect(result.to).toMatchObject({ id: to.id, environment: 'staging' });

    const byKey = Object.fromEntries(result.changes.map((change: { key: string }) => [change.key, change]));
    expect(byKey['added.flag']).toMatchObject({ type: 'added', to: true });
    expect(byKey['database.ssl']).toMatchObject({ type: 'added', to: true });
    expect(byKey['features.oldCheckout']).toMatchObject({ type: 'removed', from: false });
    expect(byKey['database.host']).toMatchObject({ type: 'modified', from: 'db-dev', to: 'db-staging' });
    expect(byKey['database.pool.max']).toMatchObject({ type: 'modified', from: 10, to: 20 });
    expect(byKey['api.retries']).toMatchObject({ type: 'modified', from: 2, to: 3 });
    expect(byKey['features.newCheckout']).toMatchObject({ type: 'modified', from: true, to: false });
    expect(result.changes).toHaveLength(7);
  });

  it('reports no changes when only key order differs', async () => {
    context = await createTestContext();
    const application = await registerApplication(context.app);
    const from = await saveSnapshot(context.app, application.id, 'dev', { a: { x: 1, y: 2 } });
    const to = await saveSnapshot(context.app, application.id, 'stage', { a: { y: 2, x: 1 } });

    const result = (await compareIds(from.id, to.id)).json();
    expect(result.summary).toMatchObject({ totalKeys: 2, unchanged: 2, added: 0, removed: 0, modified: 0 });
    expect(result.changes).toEqual([]);
  });

  it('treats arrays as single values and detects type changes', async () => {
    const arrayResult = compareConfigs({ list: [1, 2] }, { list: [2, 1] });
    expect(arrayResult.summary.modified).toBe(1);
    expect(arrayResult.changes[0]).toMatchObject({ key: 'list', type: 'modified' });

    const typeResult = compareConfigs({ value: '1' }, { value: 1 });
    expect(typeResult.summary.modified).toBe(1);
  });

  it('flattens nested objects to dot paths', () => {
    const leaves = flattenConfig({ db: { host: 'x', pool: { min: 1 } }, flag: true });
    expect([...leaves.keys()].sort()).toEqual(['db.host', 'db.pool.min', 'flag']);
  });

  it('rejects invalid comparisons', async () => {
    context = await createTestContext();
    const first = await registerApplication(context.app, 'one');
    const second = await registerApplication(context.app, 'two');
    const a = await saveSnapshot(context.app, first.id, 'dev', { x: 1 });
    const b = await saveSnapshot(context.app, first.id, 'stage', { x: 2 });
    const c = await saveSnapshot(context.app, second.id, 'dev', { x: 1 });

    expect((await compareIds(a.id, b.id)).statusCode).toBe(200);
    expect((await compareIds(a.id, a.id)).statusCode).toBe(400);
    expect((await compareIds(a.id, c.id)).statusCode).toBe(400);
    expect((await compareIds(a.id, 'missing')).statusCode).toBe(404);

    const invalid = await context.app.inject({
      method: 'POST',
      url: '/api/configurations/compare',
      payload: { fromId: a.id },
    });
    expect(invalid.statusCode).toBe(400);
  });
});
