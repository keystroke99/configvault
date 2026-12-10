import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import pino, { type Logger } from 'pino';
import { ZodError } from 'zod';
import { config } from './config';
import { HttpError } from './errors';
import { pinoRedactPaths, REDACTED } from './redact';
import { registerApplicationRoutes } from './routes/applications';
import { registerConfigurationRoutes } from './routes/configurations';
import { registerMetaRoutes } from './routes/meta';
import { registerStatic } from './static';
import type { Store } from './storage/Store';

export interface AppOptions {
  store: Store;
  logger?: Logger;
  serveStatic?: boolean;
}

export function createLogger(): Logger {
  return pino({ level: config.logLevel, redact: { paths: pinoRedactPaths, censor: REDACTED } });
}

export async function createApp(options: AppOptions): Promise<FastifyInstance> {
  const logger = options.logger ?? createLogger();

  const app = Fastify({
    loggerInstance: logger as unknown as FastifyBaseLogger,
    bodyLimit: 1024 * 1024,
  }) as FastifyInstance;

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: error.issues.map((issue) => ({
          path: issue.path.map(String).join('.') || 'body',
          message: issue.message,
        })),
      });
    }

    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: error.code, message: error.message });
    }

    const err = error as { message?: string; statusCode?: number; code?: string };
    const status = err.statusCode ?? 500;
    if (status >= 400 && status < 500) {
      return reply.code(status).send({ error: 'BAD_REQUEST', message: err.message ?? 'Invalid request' });
    }

    // Never log the raw error object: it may carry request payloads.
    request.log.error({ err: { message: err.message, code: err.code } }, 'unhandled error');
    return reply.code(500).send({ error: 'INTERNAL_ERROR', message: 'Unexpected server error' });
  });

  await registerMetaRoutes(app, options.store);
  await registerApplicationRoutes(app, options.store);
  await registerConfigurationRoutes(app, options.store);

  const staticServed = options.serveStatic && (await registerStatic(app, config.frontendDist));
  if (!staticServed) {
    app.setNotFoundHandler((request, reply) =>
      reply.code(404).send({ error: 'NOT_FOUND', message: `Route ${request.method} ${request.url} not found` }),
    );
  }

  return app;
}
