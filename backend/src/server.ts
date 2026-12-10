import { createApp, createLogger } from './app';
import { config } from './config';
import { JsonlFileStore } from './storage/JsonlFileStore';

async function main(): Promise<void> {
  const logger = createLogger();
  const store = new JsonlFileStore(config.dataDir, logger);
  await store.init();

  const app = await createApp({ store, logger, serveStatic: true });
  const address = await app.listen({ port: config.port, host: config.host });
  logger.info({ address, dataDir: config.dataDir }, 'configvault api listening');

  const shutdown = async () => {
    try {
      await app.close();
      process.exit(0);
    } catch (error) {
      logger.error({ err: error }, 'error during shutdown');
      process.exit(1);
    }
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Failed to start CONFIGVAULT:', error);
  process.exit(1);
});
