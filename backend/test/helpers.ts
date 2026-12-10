import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import pino from 'pino';
import { createApp } from '../src/app';
import type { Application, ConfigurationData, ConfigurationSnapshot } from '../src/models';
import { JsonlFileStore } from '../src/storage/JsonlFileStore';

const silentLogger = () => pino({ level: 'silent' });

export interface TestContext {
  app: FastifyInstance;
  store: JsonlFileStore;
  dir: string;
  close: () => Promise<void>;
}

export async function createTestContext(): Promise<TestContext> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'configvault-test-'));
  const logger = silentLogger();
  const store = new JsonlFileStore(dir, logger);
  await store.init();
  const app = await createApp({ store, logger, serveStatic: false });

  return {
    app,
    store,
    dir,
    close: async () => {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

export async function registerApplication(app: FastifyInstance, name = 'checkout-api'): Promise<Application> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/applications',
    payload: { name },
  });
  if (response.statusCode !== 201) throw new Error(`Failed to register test application: ${response.body}`);
  return response.json() as Application;
}

export async function saveSnapshot(
  app: FastifyInstance,
  applicationId: string,
  environment: string,
  config: ConfigurationData,
): Promise<ConfigurationSnapshot> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/configurations',
    payload: { applicationId, environment, config },
  });
  if (response.statusCode !== 201) throw new Error(`Failed to save test snapshot: ${response.body}`);
  return response.json() as ConfigurationSnapshot;
}
