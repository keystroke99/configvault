import { afterEach, describe, expect, it } from 'vitest';
import { createTestContext, registerApplication, type TestContext } from './helpers';

describe('application registration', () => {
  let context: TestContext;

  afterEach(async () => {
    await context?.close();
  });

  it('registers and lists an application', async () => {
    context = await createTestContext();
    const created = await context.app.inject({
      method: 'POST',
      url: '/api/applications',
      payload: { name: 'checkout-api', description: 'Checkout service' },
    });

    expect(created.statusCode).toBe(201);
    const application = created.json();
    expect(application).toMatchObject({ name: 'checkout-api', description: 'Checkout service' });
    expect(application.id).toBeTruthy();
    expect(application.createdAt).toBeTruthy();

    const list = await context.app.inject({ method: 'GET', url: '/api/applications' });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([application]);
  });

  it('rejects duplicate names case-insensitively', async () => {
    context = await createTestContext();
    await registerApplication(context.app, 'checkout-api');

    const duplicate = await context.app.inject({
      method: 'POST',
      url: '/api/applications',
      payload: { name: 'CHECKOUT-API' },
    });

    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json()).toMatchObject({ error: 'CONFLICT' });
  });

  it('rejects invalid input with validation details', async () => {
    context = await createTestContext();

    const emptyName = await context.app.inject({
      method: 'POST',
      url: '/api/applications',
      payload: { name: '   ' },
    });
    expect(emptyName.statusCode).toBe(400);
    expect(emptyName.json().error).toBe('VALIDATION_ERROR');
    expect(emptyName.json().details.length).toBeGreaterThan(0);

    const extraField = await context.app.inject({
      method: 'POST',
      url: '/api/applications',
      payload: { name: 'svc', unexpected: true },
    });
    expect(extraField.statusCode).toBe(400);
  });
});
