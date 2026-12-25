import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { assertEnv, env } from '../config/env.js';

/** Connects, runs one task, and always disconnects. */
export async function runScript(task) {
  try {
    assertEnv();
    await connectDb(env.mongoUri);
    await task();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
