import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import type { PeopleSearchService } from './domain/peopleSearchService.js';
import { errorHandler, notFoundHandler } from './http/errors.js';
import { createApiRouter } from './http/routes.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const openApiPath = path.resolve(here, here.includes(`${path.sep}dist${path.sep}`) ? '../..' : '..', 'openapi.yaml');

/** Builds the Express app around a given service instance (kept separate from the server for tests). */
export function createApp(service: PeopleSearchService): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/openapi.yaml', (_req, res, next) => {
    try {
      res.type('application/yaml').send(readFileSync(openApiPath, 'utf8'));
    } catch (err) {
      next(err);
    }
  });

  app.use(createApiRouter(service));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
