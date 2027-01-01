import { createServer as createHttpServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const geometryRoot = path.join(projectRoot, 'modules', 'geometry');
const statisticsRoot = path.join(projectRoot, 'modules', 'statistics');
const host = process.env.MATRIXPRO_HOST ?? '127.0.0.1';
const port = Number(process.env.MATRIXPRO_PORT ?? 5191);
const configuredOrigins = (process.env.MATRIXPRO_BACKEND_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const localOrigins = [`http://127.0.0.1:${port}`, `http://localhost:${port}`];
process.env.MATRIXPRO_BACKEND_ALLOWED_ORIGINS = [
  ...new Set([...configuredOrigins, ...localOrigins]),
].join(',');

const { handleBackendRequest } = await import('../backend/start.mjs');

let appVite;
let geometryVite;
let statisticsVite;

function handleMiddlewareError(error, response) {
  console.error('Development server request failed.', error);
  if (!response.headersSent) {
    response.statusCode = 500;
    response.end('Internal Server Error');
  } else {
    response.destroy(error);
  }
}

const server = createHttpServer((request, response) => {
  const requestPath = request.url?.split('?')[0] ?? '/';
  if (requestPath === '/health' || requestPath.startsWith('/api/')) {
    void handleBackendRequest(request, response);
    return;
  }
  if (requestPath === '/geometry' || requestPath.startsWith('/geometry/')) {
    geometryVite.middlewares(request, response, (error) => {
      if (error) handleMiddlewareError(error, response);
      else {
        response.statusCode = 404;
        response.end('Not Found');
      }
    });
    return;
  }
  if (requestPath === '/statistics-app' || requestPath.startsWith('/statistics-app/')) {
    statisticsVite.middlewares(request, response, (error) => {
      if (error) handleMiddlewareError(error, response);
      else {
        response.statusCode = 404;
        response.end('Not Found');
      }
    });
    return;
  }
  appVite.middlewares(request, response, (error) => {
    if (error) handleMiddlewareError(error, response);
    else {
      response.statusCode = 404;
      response.end('Not Found');
    }
  });
});

appVite = await createViteServer({
  configFile: path.join(projectRoot, 'vite.config.ts'),
  root: projectRoot,
  server: {
    middlewareMode: true,
    ws: { server, path: '/__vite_hmr' },
  },
});

geometryVite = await createViteServer({
  configFile: path.join(geometryRoot, 'vite.config.js'),
  root: geometryRoot,
  base: '/geometry/',
  server: {
    middlewareMode: true,
    ws: { server, path: '/geometry/__vite_hmr' },
  },
});

statisticsVite = await createViteServer({
  configFile: path.join(statisticsRoot, 'vite.config.js'),
  root: statisticsRoot,
  base: '/statistics-app/',
  server: {
    middlewareMode: true,
    ws: { server, path: '/statistics-app/__vite_hmr' },
  },
});

server.listen(port, host, () => {
  console.log(`ZenithMath listening on http://${host}:${port}`);
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  await Promise.all([appVite.close(), geometryVite.close(), statisticsVite.close()]);
  server.close();
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    void shutdown();
  });
}
