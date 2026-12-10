import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { conflict } from '../errors';
import type { Application } from '../models';
import { createApplicationSchema } from '../schemas';
import type { Store } from '../storage/Store';

export async function registerApplicationRoutes(app: FastifyInstance, store: Store): Promise<void> {
  app.post('/api/applications', async (request, reply) => {
    const input = createApplicationSchema.parse(request.body);

    if (await store.findApplicationByName(input.name)) {
      throw conflict(`An application named "${input.name}" is already registered`);
    }

    const application: Application = {
      id: randomUUID(),
      name: input.name,
      ...(input.description ? { description: input.description } : {}),
      createdAt: new Date().toISOString(),
    };

    await store.addApplication(application);
    request.log.info({ applicationId: application.id, name: application.name }, 'application registered');
    return reply.code(201).send(application);
  });

  app.get('/api/applications', async () => store.listApplications());
}
