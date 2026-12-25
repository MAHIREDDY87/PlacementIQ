import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { assertEnv, env } from '../config/env.js';
import { ensureAdmin } from './adminAccount.js';
import { ensureRoles } from './seedDemo.js';

try {
  assertEnv();
  await connectDb(env.mongoUri);
  const { user, created } = await ensureAdmin();
  if (created) console.log(`Admin account created for ${user.email}`);
  else console.log(`An account for ${user.email} already exists (role: ${user.role}). Nothing was changed.`);
  const roles = await ensureRoles();
  console.log(`${roles.size} job roles are in the catalogue.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
