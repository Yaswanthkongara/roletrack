import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import mongoose from 'mongoose';
import applications from './routes/applications.js';

const clientDirectory = fileURLToPath(new URL('../../client/dist/', import.meta.url));
const clientIndex = join(clientDirectory, 'index.html');

export function createApp({ serveClient = process.env.NODE_ENV === 'production' } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '24kb' }));

  const api = express.Router();
  api.get('/health', (_request, response) => {
    const connected = mongoose.connection.readyState === 1;
    const status = connected ? 'ok' : 'unavailable';
    return response.status(connected ? 200 : 503).json({ status });
  });
  api.use('/applications', applications);
  api.use((_request, response) => response.status(404).json({ message: 'API route not found.' }));
  app.use('/api', api);

  if (serveClient && existsSync(clientIndex)) {
    app.use(express.static(clientDirectory));
    app.get('/{*path}', (request, response, next) => {
      if (!request.accepts('html')) return next();
      return response.sendFile(clientIndex);
    });
  }

  app.use((_request, response) => response.status(404).json({ message: 'Route not found.' }));
  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);

    if (error.type === 'entity.parse.failed') {
      return response.status(400).json({ message: 'Send a valid JSON request body.' });
    }
    if (error.type === 'entity.too.large') {
      return response.status(413).json({ message: 'The request body is too large.' });
    }
    if (error instanceof mongoose.Error.ValidationError) {
      const errors = Object.fromEntries(
        Object.entries(error.errors).map(([field, detail]) => [field, detail.message]),
      );
      return response.status(400).json({ message: 'Check the application fields and try again.', errors });
    }
    if (error.status === 400) return response.status(400).json({ message: 'Invalid request.' });

    console.error(error);
    return response.status(500).json({ message: 'Something went wrong. Please try again.' });
  });

  return app;
}
