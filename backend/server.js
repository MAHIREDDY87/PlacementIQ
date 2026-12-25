import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDb } from './config/db.js';
import { assertEnv, env } from './config/env.js';

async function start() {
  assertEnv();
  await connectDb(env.mongoUri);
  const server = createApp().listen(env.port, () => console.log(`API listening on port ${env.port}`));
  server.on('error', (error) => {
    console.error(error.message);
    process.exit(1);
  });
  const stop = () => server.close(() => mongoose.disconnect().then(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

start().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
