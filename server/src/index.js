import { once } from 'node:events';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { createApp } from './app.js';

try {
  loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/roletrack';
const port = Number(process.env.PORT || 5000);
const host = process.env.HOST || '127.0.0.1';
const serveClient = process.argv.includes('--serve-client') || process.env.NODE_ENV === 'production';

try {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  const server = createApp({ serveClient }).listen(port, host);
  await once(server, 'listening');
  console.log(`RoleTrack is listening on port ${server.address().port}.`);

  const shutdown = () => {
    server.close(async () => {
      try {
        await mongoose.disconnect();
      } catch (error) {
        console.error('Database shutdown failed.', error.message);
        process.exitCode = 1;
      }
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (error) {
  console.error('RoleTrack could not start.', error.message);
  await mongoose.disconnect();
  process.exitCode = 1;
}
