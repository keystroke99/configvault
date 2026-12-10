import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
};

/** Serves an already-built Vite bundle so `npm start` works offline after `npm run build`. */
export async function registerStatic(app: FastifyInstance, distDir: string): Promise<boolean> {
  try {
    if (!(await stat(distDir)).isDirectory()) return false;
  } catch {
    return false;
  }

  const indexFile = path.join(distDir, 'index.html');

  app.setNotFoundHandler(async (request, reply) => {
    const isPageRequest = request.method === 'GET' || request.method === 'HEAD';
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (!isPageRequest || pathname.startsWith('/api/') || pathname === '/health') {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Route not found' });
    }

    const requested = path.resolve(distDir, `.${decodeURIComponent(pathname)}`);
    const isInsideDist = requested.startsWith(distDir + path.sep);
    let file = isInsideDist ? requested : indexFile;

    try {
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const contents = await readFile(file);
      return reply.type(MIME[path.extname(file)] ?? 'application/octet-stream').send(contents);
    } catch {
      return reply.type('text/html; charset=utf-8').send(await readFile(indexFile));
    }
  });

  return true;
}
