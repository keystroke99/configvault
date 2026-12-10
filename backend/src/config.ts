import path from 'node:path';

const port = Number(process.env.PORT ?? '3000');

export const config = {
  service: 'configvault',
  version: '0.1.0',
  host: process.env.HOST ?? '127.0.0.1',
  port: Number.isFinite(port) && port > 0 ? port : 3000,
  logLevel: process.env.LOG_LEVEL ?? 'info',
  // __dirname is <root>/backend/src during dev and <root>/backend/dist after build.
  dataDir: process.env.CONFIGVAULT_DATA_DIR ?? path.resolve(__dirname, '..', 'data'),
  frontendDist: path.resolve(__dirname, '..', '..', 'frontend', 'dist'),
};
