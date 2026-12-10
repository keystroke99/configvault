import { afterEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from './helpers';

describe('health endpoint', () => {
  let context: TestContext;

  afterEach(async () => {
    await context?.close();
  });

  it('reports service status', async () => {
    context = await createTestContext();
    const response = await context.app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ok', service: 'configvault', version: '0.1.0' });
    expect(response.json().uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('returns a JSON 404 for unknown routes', async () => {
    context = await createTestContext();
    const response = await context.app.inject({ method: 'GET', url: '/api/unknown' });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: 'NOT_FOUND' });
  });
});
