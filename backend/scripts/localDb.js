/* Runs a local single-node MongoDB replica set for development. Data is kept between runs. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

// Outside the project by default: cloud-synced folders such as OneDrive corrupt database files.
const dbPath = process.env.LOCAL_DB_PATH || path.join(os.homedir(), '.placementiq', 'db');
fs.mkdirSync(dbPath, { recursive: true });

const replSet = await MongoMemoryReplSet.create({
  replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger' },
  instanceOpts: [{ port: 27027, dbPath, storageEngine: 'wiredTiger' }],
});
console.log('Local MongoDB is running. Use this in .env:');
console.log('MONGODB_URI=mongodb://127.0.0.1:27027/placementiq?replicaSet=rs0');
console.log(`Data folder: ${dbPath}\nPress Ctrl+C to stop.`);

const stop = async () => {
  await replSet.stop({ doCleanup: false });
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
