import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { getDatabaseStatus, isDatabaseConnected } from './db/connectDb.js';
import { AppError } from './errors/AppError.js';
import { createSymptomRouter } from './routes/symptomRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

/**
 * Creates the configured Express application.
 *
 * @param {{
 *   symptomDeps?: Parameters<typeof createSymptomRouter>[0],
 *   clientDistDir?: string,
 * }} [options]
 */
export function createApp(options = {}) {
  const app = express();
  const clientDistDir = options.clientDistDir ?? DEFAULT_CLIENT_DIST;

  app.use(cors());
  app.use(express.json({ limit: '64kb' }));

  const routerDeps = {
    isDbReady: isDatabaseConnected,
    getDbStatus: getDatabaseStatus,
    ...options.symptomDeps,
  };

  app.use('/api', createSymptomRouter(routerDeps));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({
        error: 'Malformed JSON in request body.',
      });
    }

    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        error: err.message,
        ...(err.details ? { details: err.details } : {}),
      });
    }

    console.error('Unhandled server error:', err);
    return res.status(500).json({
      error: 'An unexpected server error occurred. Please try again.',
    });
  });

  return app;
}
