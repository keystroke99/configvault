import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { compareConfigs, flattenConfig } from '../compare';
import { badRequest, notFound } from '../errors';
import type { ComparisonResult, ConfigurationSnapshot } from '../models';
import { collectSensitivePaths, redactConfig } from '../redact';
import { compareSnapshotsSchema, createSnapshotSchema } from '../schemas';
import type { Store } from '../storage/Store';

const listQuerySchema = z
  .object({
    applicationId: z.string().trim().min(1).optional(),
    environment: z.string().trim().min(1).optional(),
  })
  .strict();

export async function registerConfigurationRoutes(app: FastifyInstance, store: Store): Promise<void> {
  // Registered before /:id so the literal path always wins.
  app.post('/api/configurations/compare', async (request): Promise<ComparisonResult> => {
    const { fromId, toId } = compareSnapshotsSchema.parse(request.body);

    const [from, to] = await Promise.all([
      store.findSnapshotById(fromId),
      store.findSnapshotById(toId),
    ]);
    if (!from) throw notFound(`Snapshot "${fromId}" was not found`);
    if (!to) throw notFound(`Snapshot "${toId}" was not found`);
    if (from.id === to.id) throw badRequest('Select two different snapshots to compare');
    if (from.applicationId !== to.applicationId) {
      throw badRequest('Snapshots must belong to the same application');
    }

    const { changes, summary } = compareConfigs(from.config, to.config);
    const toRef = ({ id, applicationId, environment, createdAt }: ConfigurationSnapshot) => ({
      id,
      applicationId,
      environment,
      createdAt,
    });

    request.log.info(
      { fromId, toId, added: summary.added, removed: summary.removed, modified: summary.modified },
      'snapshots compared',
    );

    return { from: toRef(from), to: toRef(to), summary, changes };
  });

  app.post('/api/configurations', async (request, reply) => {
    const input = createSnapshotSchema.parse(request.body);
    const application = await store.findApplicationById(input.applicationId);
    if (!application) throw notFound(`Application "${input.applicationId}" was not found`);

    // Sensitive values are masked before they reach persistence, logs or the UI.
    const config = redactConfig(input.config);
    const sensitivePaths = collectSensitivePaths(input.config);
    const snapshot: ConfigurationSnapshot = {
      id: randomUUID(),
      applicationId: application.id,
      environment: input.environment.toLowerCase(),
      config,
      createdAt: new Date().toISOString(),
      keyCount: flattenConfig(config).size,
    };

    await store.addSnapshot(snapshot);
    request.log.info(
      {
        snapshotId: snapshot.id,
        applicationId: application.id,
        environment: snapshot.environment,
        keyCount: snapshot.keyCount,
        redactedKeys: sensitivePaths.length,
      },
      'configuration snapshot stored',
    );
    return reply.code(201).send(snapshot);
  });

  app.get('/api/configurations', async (request) => {
    const parsed = listQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw badRequest('Invalid query parameters');
    }
    const environment = parsed.data.environment?.toLowerCase();
    return store.listSnapshots({
      ...(parsed.data.applicationId ? { applicationId: parsed.data.applicationId } : {}),
      ...(environment ? { environment } : {}),
    });
  });

  app.get<{ Params: { id: string } }>('/api/configurations/:id', async (request) => {
    const snapshot = await store.findSnapshotById(request.params.id);
    if (!snapshot) throw notFound(`Snapshot "${request.params.id}" was not found`);
    return snapshot;
  });
}
