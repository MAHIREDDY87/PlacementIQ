/* npm run seed            add (or refresh) demo data
 * npm run seed -- --clear remove demo data only */
import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { assertEnv, env } from '../config/env.js';
import { password } from '../validators/authValidators.js';
import { ensureAdmin } from './adminAccount.js';
import { DEMO_STUDENT_EMAIL, removeDemoData, seedDemo } from './seedDemo.js';

try {
  assertEnv();
  if (env.isProduction && !process.argv.includes('--allow-production')) {
    throw new Error('Refusing to change demo data in production. Add --allow-production if you mean it.');
  }
  const studentPassword = process.env.DEMO_STUDENT_PASSWORD;
  if (studentPassword && !password.safeParse(studentPassword).success) {
    throw new Error('DEMO_STUDENT_PASSWORD needs 8 or more characters with a letter and a number');
  }
  await connectDb(env.mongoUri);
  if (process.argv.includes('--clear')) {
    await removeDemoData();
    console.log('Demo data removed.');
  } else {
    const { user, created } = await ensureAdmin();
    const summary = await seedDemo({ admin: user, studentPassword });
    console.log(`Demo data ready: ${summary.companies} company drives, ${summary.students} students, ${summary.offers} verified offers.`);
    console.log(`Admin: ${user.email}${created ? '' : ' (existing account, unchanged)'}`);
    console.log(studentPassword ? `Student: ${DEMO_STUDENT_EMAIL}` : 'Set DEMO_STUDENT_PASSWORD and run again for a student login.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
