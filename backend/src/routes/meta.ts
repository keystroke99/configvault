import type { FastifyInstance } from 'fastify';
import { flattenConfig } from '../compare';
import { config } from '../config';
import type { Stats } from '../models';
import type { Store } from '../storage/Store';

export async function registerMetaRoutes(app: FastifyInstance, store: Store): Promise<void> {
  app.get('/health', async () => ({
    status: 'ok',
    service: config.service,
    version: config.version,
    uptimeSeconds: Math.round(process.uptime()),
  }));

  app.get('/api/stats', async (): Promise<Stats> => {
    const [applications, snapshots] = await Promise.all([
      store.listApplications(),
      store.listSnapshots(),
    ]);

    const keys = new Set<string>();
    const environments = new Set<string>();
    for (const snapshot of snapshots) {
      environments.add(snapshot.environment);
      for (const key of flattenConfig(snapshot.config).keys()) keys.add(key);
    }

    return {
      applications: applications.length,
      snapshots: snapshots.length,
      environments: environments.size,
      trackedKeys: keys.size,
      lastSnapshotAt: snapshots.length ? snapshots[snapshots.length - 1].createdAt : null,
    };
  });
}
